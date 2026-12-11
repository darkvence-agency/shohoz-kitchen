/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

/**
 * A landing page as customers see it: its sections in order, drawn in its template, with
 * the order form (the page's checkout) among them. The order goes through the normal guest
 * checkout, so stock, the double-order block, the block list and the delivery charge all
 * apply as on the shop.
 *
 * The editor's live preview draws the same component with `preview`: empty sections show
 * a placeholder instead of disappearing, sections can be clicked to edit them, nothing is
 * tracked and the form does not place real orders.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
    FiCheckCircle, FiMinus, FiPlus, FiStar, FiPhoneCall, FiTruck, FiShield, FiRefreshCw, FiPhone, FiGift, FiClock,
    FiDollarSign, FiPlay,
} from 'react-icons/fi';
import { trackBeginCheckout, trackPurchase, trackViewItem, type TrackItem } from '@/lib/marketing';
import { telHref } from '@/utils/contactLinks';
import {
    fontOf, hasContent, radiusOf, sectionMeta, templateOf, textOn,
    type LandingSection, type LandingTheme, type TemplateId,
} from './builder';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const taka = (n: number) => `৳${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const DEFAULT_CTA = 'এখনই অর্ডার করুন';

/** Mirrors catalogUnitPrice() in order.service.ts: what the server will charge per unit. */
function unitPrice(product: any, variant: any | null): number {
    if (variant) return Number(variant.price) || 0;
    const now = Date.now();
    const start = product.offerStartDate ? new Date(product.offerStartDate).getTime() : NaN;
    const end = product.offerEndDate ? new Date(product.offerEndDate).getTime() : NaN;
    const active = (isNaN(start) || now >= start) && (isNaN(end) || now <= end);
    if (active) return Number(product.price) || 0;
    return Number(product.originalPrice) > 0 ? Number(product.originalPrice) : Number(product.price) || 0;
}

/** A YouTube or Facebook link as an embeddable player URL, or '' for anything else. */
function embedUrl(raw: string): string {
    const url = String(raw || '').trim();
    const yt = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i.exec(url);
    if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
    if (/^https:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.watch)\//i.test(url)) return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`;
    return '';
}

/** 01XXXXXXXXX from what the customer typed (+880…, spaces, dashes), or '' when it is not a mobile number. */
function bdMobile(raw: string): string {
    let d = raw.replace(/\D/g, '');
    if (d.startsWith('880')) d = d.slice(2);
    if (d.length === 10 && d.startsWith('1')) d = `0${d}`;
    return /^01[3-9]\d{8}$/.test(d) ? d : '';
}

/* ─── Look ──────────────────────────────────────────────── */

/** Everything a section needs to draw itself. */
interface Ctx {
    tpl: TemplateId;
    product: any;
    price: number;
    listPrice: number;
    preview: boolean;
    sitePhone: string;
    scrollToOrder: () => void;
}

const isHex = (c: string) => /^#[0-9a-f]{6}$/i.test(c);
/** A colour as typed: only a full #rrggbb counts (the editor may be mid-way through typing one). */
const hex = (c?: string) => (c && isHex(c) ? c : '');

/** The page's colours, corners and font as CSS variables, every section reads them. */
function themeStyle(template: TemplateId, theme: Partial<LandingTheme>): React.CSSProperties {
    const tpl = templateOf(template);
    const primary = hex(theme.primary) || tpl.defaults.primary;
    const accent = hex(theme.accent) || tpl.defaults.accent || primary;
    const r = radiusOf(theme.radius);
    return {
        '--lp-primary': primary || 'var(--color-primary)',
        '--lp-primary-text': isHex(primary) ? textOn(primary) : '#ffffff',
        '--lp-accent': accent || 'var(--color-primary)',
        '--lp-accent-text': isHex(accent) ? textOn(accent) : '#ffffff',
        '--lp-bg': hex(theme.background) || tpl.defaults.background,
        '--lp-card': r.card,
        '--lp-btn': r.button,
        '--lp-font': fontOf(theme.font).family,
    } as React.CSSProperties;
}

function CtaButton({ children, onClick, className = '', big = false }: { children: React.ReactNode; onClick?: () => void; className?: string; big?: boolean }) {
    return (
        <button type="button" onClick={onClick}
            className={`inline-flex items-center justify-center gap-2 bg-[var(--lp-accent)] font-bold text-[var(--lp-accent-text)] shadow-lg transition hover:brightness-95 active:scale-[0.98] ${big ? 'px-9 py-4 text-lg sm:text-xl' : 'px-7 py-3 text-base'} ${className}`}
            style={{ borderRadius: 'var(--lp-btn)' }}>
            {children}
        </button>
    );
}

function Heading({ tpl, children, align = 'center' }: { tpl: TemplateId; children: React.ReactNode; align?: 'left' | 'center' }) {
    if (!children) return null;
    if (tpl === 'bold') {
        return (
            <div className={`mb-6 ${align === 'center' ? 'text-center' : ''}`}>
                <h2 className="text-2xl font-extrabold leading-snug sm:text-3xl">{children}</h2>
                <span className={`mt-3 block h-1.5 w-16 rounded-full bg-[var(--lp-accent)] ${align === 'center' ? 'mx-auto' : ''}`} />
            </div>
        );
    }
    if (tpl === 'story') {
        return <h2 className={`mb-6 text-2xl font-bold leading-snug sm:text-4xl ${align === 'center' ? 'text-center' : ''}`}>{children}</h2>;
    }
    return <h2 className={`mb-4 text-xl font-bold sm:text-2xl ${align === 'center' ? 'text-center' : ''}`}>{children}</h2>;
}

/**
 * One section's frame in the template: a white card on the page (Classic) or a full-width
 * band (Bold Offer, Story). A section's own background replaces the template's.
 */
function Frame({ tpl, index, bg, children, wide = false }: { tpl: TemplateId; index: number; bg: string; children: React.ReactNode; wide?: boolean }) {
    const style: React.CSSProperties = bg ? { background: bg, color: textOn(bg) } : {};
    if (tpl === 'classic') {
        return (
            <div className="mx-auto max-w-3xl px-4 py-2.5">
                <div className="bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.06)] sm:p-7" style={{ borderRadius: 'var(--lp-card)', ...style }}>{children}</div>
            </div>
        );
    }
    const band: React.CSSProperties = tpl === 'bold'
        ? { background: index % 2 ? 'var(--lp-bg)' : '#ffffff' }
        : { background: index % 2 ? 'color-mix(in srgb, var(--lp-primary) 6%, #ffffff)' : 'var(--lp-bg)' };
    return (
        <div style={{ ...band, ...style }}>
            <div className={`mx-auto px-4 ${wide ? 'max-w-5xl' : tpl === 'story' ? 'max-w-4xl' : 'max-w-3xl'} ${tpl === 'story' ? 'py-14 sm:py-20' : 'py-10 sm:py-14'}`}>{children}</div>
        </div>
    );
}

/* ─── Sections ──────────────────────────────────────────── */

function Price({ ctx, size = 'lg' }: { ctx: Ctx; size?: 'lg' | 'xl' }) {
    const off = ctx.listPrice > ctx.price ? Math.round(((ctx.listPrice - ctx.price) / ctx.listPrice) * 100) : 0;
    return (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className={`font-extrabold ${size === 'xl' ? 'text-4xl sm:text-5xl' : 'text-3xl'}`}>{taka(ctx.price)}</span>
            {off > 0 && <span className="text-lg line-through opacity-50">{taka(ctx.listPrice)}</span>}
            {off > 0 && <span className="rounded-full bg-[var(--lp-accent)] px-2.5 py-0.5 text-sm font-bold text-[var(--lp-accent-text)]">{off}% ছাড়</span>}
        </div>
    );
}

function Hero({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const d = s.data;
    const image = d.image || ctx.product.thumbnail;
    const headline = d.headline || ctx.product.name;
    const cta = d.buttonText || DEFAULT_CTA;

    if (ctx.tpl === 'bold') {
        return (
            <section className="relative overflow-hidden text-[var(--lp-primary-text)]"
                style={{ background: s.bg || 'linear-gradient(140deg, var(--lp-primary), color-mix(in srgb, var(--lp-primary) 62%, #000))', ...(s.bg ? { color: textOn(s.bg) } : {}) }}>
                <div className="mx-auto max-w-3xl px-4 pb-12 pt-10 text-center sm:pt-14">
                    {d.offerText && <p className="mb-4 inline-block -rotate-1 bg-[var(--lp-accent)] px-4 py-1.5 text-sm font-extrabold text-[var(--lp-accent-text)] shadow sm:text-base" style={{ borderRadius: 'var(--lp-btn)' }}>{d.offerText}</p>}
                    <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl">{headline}</h1>
                    {d.subheadline && <p className="mx-auto mt-4 max-w-2xl whitespace-pre-line text-base opacity-90 sm:text-lg">{d.subheadline}</p>}
                    {image && (
                        <div className="mx-auto mt-7 max-w-xl bg-white p-2 shadow-2xl" style={{ borderRadius: 'var(--lp-card)' }}>
                            <img src={image} alt={ctx.product.name || ''} className="max-h-[420px] w-full object-contain" style={{ borderRadius: 'calc(var(--lp-card) - 4px)' }} />
                        </div>
                    )}
                    {d.showPrice !== false && <div className="mt-6 flex justify-center"><Price ctx={ctx} size="xl" /></div>}
                    <CtaButton big onClick={ctx.scrollToOrder} className="mt-6 animate-[pulse_2.4s_ease-in-out_infinite]">{cta}</CtaButton>
                </div>
            </section>
        );
    }

    if (ctx.tpl === 'story') {
        return (
            <section style={s.bg ? { background: s.bg, color: textOn(s.bg) } : { background: 'var(--lp-bg)' }}>
                <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-12 sm:py-16 md:grid-cols-2 md:gap-12">
                    <div className="order-2 md:order-1">
                        {d.offerText && <p className="mb-3 text-sm font-bold uppercase tracking-wide text-[var(--lp-primary)]">{d.offerText}</p>}
                        <h1 className="text-3xl font-bold leading-tight sm:text-5xl">{headline}</h1>
                        {d.subheadline && <p className="mt-4 whitespace-pre-line text-lg leading-relaxed opacity-75">{d.subheadline}</p>}
                        {d.showPrice !== false && <div className="mt-6"><Price ctx={ctx} /></div>}
                        <CtaButton big onClick={ctx.scrollToOrder} className="mt-7">{cta}</CtaButton>
                    </div>
                    {image && (
                        <div className="order-1 md:order-2">
                            <img src={image} alt={ctx.product.name || ''} className="aspect-square w-full bg-white object-cover shadow-xl" style={{ borderRadius: 'var(--lp-card)' }} />
                        </div>
                    )}
                </div>
            </section>
        );
    }

    return (
        <section style={s.bg ? { background: s.bg, color: textOn(s.bg) } : { background: 'linear-gradient(180deg, color-mix(in srgb, var(--lp-primary) 12%, #fff), var(--lp-bg))' }}>
            <div className="mx-auto max-w-3xl px-4 pb-8 pt-9 text-center">
                {d.offerText && <p className="mb-3 inline-block bg-[var(--lp-primary)] px-4 py-1 text-sm font-semibold text-[var(--lp-primary-text)]" style={{ borderRadius: 999 }}>{d.offerText}</p>}
                <h1 className="text-2xl font-extrabold leading-snug sm:text-4xl">{headline}</h1>
                {d.subheadline && <p className="mx-auto mt-3 max-w-2xl whitespace-pre-line text-base opacity-75 sm:text-lg">{d.subheadline}</p>}
                {image && <img src={image} alt={ctx.product.name || ''} className="mx-auto mt-6 max-h-[440px] w-full object-contain" style={{ borderRadius: 'var(--lp-card)' }} />}
                {d.showPrice !== false && <div className="mt-5 flex justify-center text-[var(--lp-primary)]"><Price ctx={ctx} /></div>}
                <CtaButton big onClick={ctx.scrollToOrder} className="mt-6">{cta}</CtaButton>
            </div>
        </section>
    );
}

function Countdown({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const end = new Date(s.data.endsAt).getTime();
    // Unknown until the browser runs it: the server's clock would not match the
    // browser's second, and React would throw the page's HTML away.
    const [now, setNow] = useState<number | null>(null);
    useEffect(() => {
        const tick = () => setNow(Date.now());
        const first = setTimeout(tick, 0);
        const t = setInterval(tick, 1000);
        return () => { clearTimeout(first); clearInterval(t); };
    }, []);
    const left = now === null ? null : Math.max(0, end - now);
    if (left === 0 && !ctx.preview) return null;
    const parts = [
        [Math.floor((left ?? 0) / 86400000), 'দিন'],
        [Math.floor((left ?? 0) / 3600000) % 24, 'ঘণ্টা'],
        [Math.floor((left ?? 0) / 60000) % 60, 'মিনিট'],
        [Math.floor((left ?? 0) / 1000) % 60, 'সেকেন্ড'],
    ] as const;
    const dark = ctx.tpl === 'bold';
    return (
        <div className="text-center">
            {s.data.heading && <p className="mb-4 text-lg font-bold sm:text-xl">{s.data.heading}</p>}
            <div className="flex justify-center gap-2 sm:gap-3" aria-label="Offer ends in">
                {parts.map(([n, label]) => (
                    <div key={label} className={`min-w-[68px] px-2 py-3 text-center shadow-sm sm:min-w-[84px] ${dark ? 'bg-gray-900 text-white' : 'text-gray-900 ring-1 ring-black/5'}`}
                        style={{ borderRadius: 'var(--lp-btn)', ...(dark ? {} : { background: 'color-mix(in srgb, var(--lp-primary) 8%, #fff)' }) }}>
                        <div className={`text-2xl font-extrabold tabular-nums sm:text-4xl ${dark ? 'text-[var(--lp-accent)]' : 'text-[var(--lp-primary)]'}`}>{left === null ? '--' : String(n).padStart(2, '0')}</div>
                        <div className="text-xs opacity-70">{label}</div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function Video({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const src = embedUrl(s.data.url);
    return (
        <>
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            {src ? (
                <div className="relative w-full overflow-hidden bg-black pt-[56.25%] shadow-lg" style={{ borderRadius: 'var(--lp-card)' }}>
                    <iframe src={src} title="Product video" className="absolute inset-0 h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
                </div>
            ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-gray-900/90 text-white/70" style={{ borderRadius: 'var(--lp-card)' }}>
                    <FiPlay size={36} />
                    <span className="text-sm">{s.data.url ? 'Only YouTube and Facebook links can be shown' : 'Paste a YouTube or Facebook link'}</span>
                </div>
            )}
        </>
    );
}

function Benefits({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const items: string[] = (s.data.items || []).filter((x: string) => String(x).trim());
    if (s.data.style === 'cards') {
        return (
            <>
                <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
                <div className="grid gap-3 sm:grid-cols-2">
                    {items.map((b, i) => (
                        <div key={i} className="flex items-start gap-3 bg-white p-4 text-gray-800 shadow-sm ring-1 ring-black/5" style={{ borderRadius: 'var(--lp-card)' }}>
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--lp-accent)] text-[var(--lp-accent-text)]"><FiCheckCircle size={18} /></span>
                            <span className="pt-1.5 font-semibold leading-snug">{b}</span>
                        </div>
                    ))}
                </div>
            </>
        );
    }
    return (
        <>
            <Heading tpl={ctx.tpl} align={ctx.tpl === 'story' ? 'left' : 'center'}>{s.data.heading}</Heading>
            <ul className="space-y-3">
                {items.map((b, i) => (
                    <li key={i} className="flex items-start gap-3 text-base sm:text-lg"><FiCheckCircle className="mt-1 shrink-0 text-[var(--lp-primary)]" size={20} /> {b}</li>
                ))}
            </ul>
        </>
    );
}

function Gallery({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const images: string[] = (s.data.images || []).filter(Boolean);
    return (
        <>
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            <div className={`grid gap-3 ${s.data.columns === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
                {images.map((src, i) => <img key={i} src={src} alt="" className="aspect-square w-full bg-white object-cover shadow-sm" style={{ borderRadius: 'var(--lp-btn)' }} loading="lazy" />)}
            </div>
        </>
    );
}

function TextBlock({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const center = s.data.align === 'center';
    return (
        <div className={center ? 'text-center' : ''}>
            <Heading tpl={ctx.tpl} align={center ? 'center' : 'left'}>{s.data.heading}</Heading>
            {s.data.body && <p className="whitespace-pre-line text-base leading-relaxed opacity-80 sm:text-lg">{s.data.body}</p>}
        </div>
    );
}

function ImageText({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const d = s.data;
    return (
        <div className="grid items-center gap-6 md:grid-cols-2 md:gap-10">
            {d.image && <img src={d.image} alt="" className={`aspect-[4/3] w-full bg-white object-cover shadow-md ${d.imageSide === 'right' ? 'md:order-2' : ''}`} style={{ borderRadius: 'var(--lp-card)' }} loading="lazy" />}
            <div className={d.image ? '' : 'md:col-span-2'}>
                <Heading tpl={ctx.tpl} align="left">{d.heading}</Heading>
                {d.body && <p className="whitespace-pre-line text-base leading-relaxed opacity-80 sm:text-lg">{d.body}</p>}
                {d.buttonText && <CtaButton onClick={ctx.scrollToOrder} className="mt-5">{d.buttonText}</CtaButton>}
            </div>
        </div>
    );
}

function Reviews({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const items: any[] = (s.data.items || []).filter((r: any) => r && (String(r.text || '').trim() || String(r.name || '').trim() || r.image));
    return (
        <>
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            <div className={`grid gap-3 ${ctx.tpl === 'classic' ? '' : 'sm:grid-cols-2'}`}>
                {items.map((r, i) => (
                    <figure key={i} className="bg-white p-4 text-gray-800 shadow-sm ring-1 ring-black/5" style={{ borderRadius: 'var(--lp-card)' }}>
                        {r.image && <img src={r.image} alt="" className="mb-3 max-h-72 w-full object-contain" style={{ borderRadius: 'var(--lp-btn)' }} loading="lazy" />}
                        <div className="flex items-center gap-0.5 text-amber-400">{Array.from({ length: r.rating || 5 }).map((_, j) => <FiStar key={j} fill="currentColor" size={15} />)}</div>
                        {r.text && <blockquote className="mt-2 leading-relaxed text-gray-700">{r.text}</blockquote>}
                        {r.name && (
                            <figcaption className="mt-3 flex items-center gap-2 text-sm font-semibold text-gray-600">
                                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--lp-primary)] text-xs text-[var(--lp-primary-text)]">{String(r.name).trim().charAt(0)}</span>
                                {r.name}
                            </figcaption>
                        )}
                    </figure>
                ))}
            </div>
        </>
    );
}

function Faq({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const items: any[] = (s.data.items || []).filter((f: any) => f && String(f.question || '').trim());
    return (
        <>
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            <div className="space-y-2">
                {items.map((f, i) => (
                    <details key={i} className="group bg-white px-4 py-3 text-gray-800 ring-1 ring-black/5" style={{ borderRadius: 'var(--lp-btn)' }}>
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
                            {f.question}
                            <FiPlus className="shrink-0 text-[var(--lp-primary)] transition group-open:rotate-45" />
                        </summary>
                        {f.answer && <p className="mt-2 whitespace-pre-line text-gray-600">{f.answer}</p>}
                    </details>
                ))}
            </div>
        </>
    );
}

const TRUST_ICON: Record<string, React.ComponentType<{ size?: number }>> = {
    truck: FiTruck, cash: FiDollarSign, shield: FiShield, refresh: FiRefreshCw, phone: FiPhone, star: FiStar, gift: FiGift, clock: FiClock,
};

function Trust({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const items: any[] = (s.data.items || []).filter((t: any) => t && (String(t.title || '').trim() || String(t.text || '').trim()));
    return (
        <>
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            <div className={`grid gap-3 ${items.length >= 3 ? 'grid-cols-1 sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                {items.map((t, i) => {
                    const Icon = TRUST_ICON[t.icon] || FiShield;
                    return (
                        <div key={i} className="flex items-center gap-3 bg-white p-4 text-gray-800 ring-1 ring-black/5 sm:flex-col sm:text-center" style={{ borderRadius: 'var(--lp-card)' }}>
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--lp-primary)]" style={{ background: 'color-mix(in srgb, var(--lp-primary) 12%, #fff)' }}><Icon size={20} /></span>
                            <div>
                                {t.title && <p className="font-bold">{t.title}</p>}
                                {t.text && <p className="text-sm text-gray-500">{t.text}</p>}
                            </div>
                        </div>
                    );
                })}
            </div>
        </>
    );
}

function CallBlock({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const phone = String(s.data.phone || ctx.sitePhone || '').trim();
    const href = telHref(phone);
    return (
        <div className="text-center">
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            {s.data.text && <p className="-mt-2 mb-5 whitespace-pre-line opacity-75">{s.data.text}</p>}
            {href ? (
                <a href={href} className="inline-flex items-center gap-2 border-2 border-[var(--lp-primary)] bg-white px-7 py-3 text-lg font-bold text-[var(--lp-primary)] shadow-sm transition hover:bg-[var(--lp-primary)] hover:text-[var(--lp-primary-text)]" style={{ borderRadius: 'var(--lp-btn)' }}>
                    <FiPhoneCall /> {s.data.buttonText || 'কল করুন'} {phone}
                </a>
            ) : (
                ctx.preview && <p className="text-sm opacity-60">No phone number yet: add one here or in Site content → Contact.</p>
            )}
        </div>
    );
}

/* ─── Order form: the page's checkout ───────────────────── */

function OrderForm({ s, ctx, page, done, setDone }: {
    s: LandingSection; ctx: Ctx; page: any;
    done: { orderId: string; total: number } | null;
    setDone: (d: { orderId: string; total: number }) => void;
}) {
    const product = ctx.product;
    const variants: any[] = Array.isArray(product.variants) ? product.variants.filter((v: any) => v && (v.color || v.size)) : [];
    const [variantIdx, setVariantIdx] = useState(0);
    const variant = variants.length ? variants[Math.min(variantIdx, variants.length - 1)] : null;
    const [qty, setQty] = useState(1);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [address, setAddress] = useState('');
    const [shipping, setShipping] = useState<number | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const startedRef = useRef(false);

    const price = unitPrice(product, variant);
    const listPrice = Number(variant ? variant.originalPrice : product.originalPrice) || 0;
    const stock = Number(variant ? variant.stock : product.stock) || 0;
    const subtotal = price * qty;
    const total = subtotal + (shipping ?? 0);
    const trackItem: TrackItem = { id: product._id, name: product.name, price, quantity: qty };
    const image = (variant && variant.image) || product.thumbnail || product.images?.[0];

    // The delivery charge for this order, from the same quote the shop's checkout uses.
    useEffect(() => {
        if (!product._id) return;
        let gone = false;
        fetch(`${API}/shipping/quote?subtotal=${subtotal}&productIds=${product._id}`)
            .then((r) => r.json())
            .then((j) => { if (!gone) setShipping(Number(j?.data?.shippingCost ?? 0)); })
            .catch(() => { if (!gone) setShipping(null); });
        return () => { gone = true; };
    }, [subtotal, product._id]);

    const onFormFocus = () => {
        if (startedRef.current || ctx.preview) return;
        startedRef.current = true;
        trackBeginCheckout([trackItem], subtotal);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        const mobile = bdMobile(phone);
        if (name.trim().length < 2) return setError('আপনার নাম লিখুন');
        if (!mobile) return setError('সঠিক মোবাইল নম্বর লিখুন (যেমন 01XXXXXXXXX)');
        if (address.trim().length < 8) return setError('সম্পূর্ণ ঠিকানা লিখুন (এলাকা, থানা, জেলা)');
        if (ctx.preview) return setError('এটা প্রিভিউ — এখান থেকে অর্ডার হয় না। লাইভ পেজে অর্ডার হবে।');
        setSubmitting(true);
        try {
            const res = await fetch(`${API}/orders/guest-checkout`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    items: [{ product: product._id, quantity: qty, ...(variant ? { color: variant.color || undefined, size: variant.size || undefined } : {}) }],
                    shippingAddress: { fullName: name.trim(), phone: mobile, address: address.trim() },
                    paymentMethod: 'cod',
                    landingPage: page.slug,
                }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(json?.errorMessages?.[0]?.message || json?.message || 'অর্ডার করা যায়নি। আবার চেষ্টা করুন।');
            const order = json?.data?.order || json?.data || {};
            const orderId = String(order.orderId || order._id || '');
            const charged = Number(order.total) || total;
            trackPurchase({ id: orderId, value: charged, shipping: Number(order.shippingCost) || 0 }, [trackItem]);
            setDone({ orderId, total: charged });
            setTimeout(() => document.getElementById('order')?.scrollIntoView({ behavior: 'smooth' }), 50);
        } catch (err: any) {
            setError(err?.message || 'অর্ডার করা যায়নি। আবার চেষ্টা করুন।');
        } finally {
            setSubmitting(false);
        }
    };

    const field = 'h-12 w-full border border-gray-300 bg-white px-4 text-base text-gray-900 outline-none transition focus:border-[var(--lp-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--lp-primary)_20%,transparent)]';
    const off = listPrice > price ? Math.round(((listPrice - price) / listPrice) * 100) : 0;

    return (
        <div id="order" className="mx-auto max-w-xl scroll-mt-4 bg-white p-5 text-gray-900 shadow-xl ring-2 ring-[var(--lp-primary)] sm:p-7" style={{ borderRadius: 'var(--lp-card)' }}>
            {done ? (
                <div className="py-6 text-center">
                    <FiCheckCircle size={52} className="mx-auto text-emerald-500" />
                    <h2 className="mt-3 text-2xl font-bold">ধন্যবাদ! অর্ডার হয়েছে</h2>
                    <p className="mt-2 text-gray-600">অর্ডার নম্বর <b>{done.orderId}</b> · মোট {taka(done.total)} (ক্যাশ অন ডেলিভারি)</p>
                    <p className="mt-1 text-gray-600">অর্ডার নিশ্চিত করতে আমরা শীঘ্রই আপনাকে কল করব।</p>
                </div>
            ) : (
                <form onSubmit={submit} onFocus={onFormFocus} noValidate>
                    <h2 className="mb-5 text-center text-xl font-bold sm:text-2xl">{s.data.heading || 'অর্ডার করতে নিচের ফর্মটি পূরণ করুন'}</h2>

                    {/* The product being bought */}
                    <div className="flex items-center gap-3 bg-gray-50 p-3" style={{ borderRadius: 'var(--lp-btn)' }}>
                        {image && <img src={image} alt="" className="h-16 w-16 shrink-0 bg-white object-cover" style={{ borderRadius: 'var(--lp-btn)' }} />}
                        <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 font-semibold leading-snug">{product.name || 'Product'}</p>
                            <p className="mt-0.5 text-sm">
                                <b className="text-[var(--lp-primary)]">{taka(price)}</b>
                                {off > 0 && <><span className="ml-2 text-gray-400 line-through">{taka(listPrice)}</span><span className="ml-2 font-semibold text-emerald-600">{off}% ছাড়</span></>}
                            </p>
                        </div>
                    </div>

                    {variants.length > 0 && (
                        <div className="mt-4">
                            <p className="mb-2 text-sm font-semibold text-gray-700">পছন্দ করুন</p>
                            <div className="flex flex-wrap gap-2">
                                {variants.map((v, i) => (
                                    <button key={i} type="button" onClick={() => setVariantIdx(i)} disabled={!(Number(v.stock) > 0)}
                                        className={`border px-3 py-1.5 text-sm ${i === variantIdx ? 'border-[var(--lp-primary)] bg-[var(--lp-primary)] text-[var(--lp-primary-text)]' : 'border-gray-300 bg-white text-gray-700'} disabled:opacity-40`}
                                        style={{ borderRadius: 'var(--lp-btn)' }}>
                                        {[v.color, v.size].filter(Boolean).join(' / ')}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="mt-4 flex items-center justify-between bg-gray-50 px-4 py-3" style={{ borderRadius: 'var(--lp-btn)' }}>
                        <span className="font-semibold text-gray-700">পরিমাণ</span>
                        <div className="flex items-center gap-3">
                            <button type="button" aria-label="কমান" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-9 w-9 items-center justify-center border border-gray-300 bg-white" style={{ borderRadius: 'var(--lp-btn)' }}><FiMinus /></button>
                            <span className="w-6 text-center text-lg font-bold">{qty}</span>
                            <button type="button" aria-label="বাড়ান" onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))} className="flex h-9 w-9 items-center justify-center border border-gray-300 bg-white" style={{ borderRadius: 'var(--lp-btn)' }}><FiPlus /></button>
                        </div>
                    </div>

                    <div className="mt-4 space-y-3">
                        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="আপনার নাম *" autoComplete="name" className={field} style={{ borderRadius: 'var(--lp-btn)' }} />
                        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="মোবাইল নম্বর *" inputMode="tel" autoComplete="tel" className={field} style={{ borderRadius: 'var(--lp-btn)' }} />
                        <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="সম্পূর্ণ ঠিকানা (বাসা, এলাকা, থানা, জেলা) *" rows={3} autoComplete="street-address"
                            className={`${field} h-auto py-3`} style={{ borderRadius: 'var(--lp-btn)' }} />
                    </div>

                    <div className="mt-4 space-y-1.5 border border-dashed border-gray-300 px-4 py-3 text-sm" style={{ borderRadius: 'var(--lp-btn)' }}>
                        <div className="flex justify-between gap-3"><span className="text-gray-600">{product.name} × {qty}</span><span>{taka(subtotal)}</span></div>
                        <div className="flex justify-between"><span className="text-gray-600">ডেলিভারি চার্জ</span><span>{shipping === null ? '—' : shipping === 0 ? 'ফ্রি' : taka(shipping)}</span></div>
                        <div className="flex justify-between border-t border-gray-200 pt-1.5 text-base font-bold"><span>মোট</span><span className="text-[var(--lp-primary)]">{taka(total)}</span></div>
                        <p className="text-xs text-gray-500">{s.data.note || 'পণ্য হাতে পেয়ে টাকা দিন (ক্যাশ অন ডেলিভারি)'}</p>
                    </div>

                    {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}

                    <button type="submit" disabled={submitting || stock <= 0}
                        className="mt-4 flex h-14 w-full items-center justify-center gap-2 bg-[var(--lp-accent)] text-lg font-bold text-[var(--lp-accent-text)] shadow-lg transition hover:brightness-95 disabled:opacity-50"
                        style={{ borderRadius: 'var(--lp-btn)' }}>
                        {stock <= 0 ? 'স্টক শেষ' : submitting ? 'অর্ডার হচ্ছে…' : <><FiPhoneCall /> {s.data.buttonText || 'অর্ডার কনফার্ম করুন'} — {taka(total)}</>}
                    </button>
                </form>
            )}
        </div>
    );
}

/* ─── Page ──────────────────────────────────────────────── */

const BODY: Record<string, React.ComponentType<{ s: LandingSection; ctx: Ctx }>> = {
    countdown: Countdown, video: Video, benefits: Benefits, gallery: Gallery, text: TextBlock, imageText: ImageText,
    reviews: Reviews, faq: Faq, trust: Trust, call: CallBlock,
};

export default function LandingView({ page, preview = false, sitePhone = '', selectedId, onSelect }: {
    page: any;
    preview?: boolean;
    sitePhone?: string;
    selectedId?: string;
    onSelect?: (id: string) => void;
}) {
    const product = page.product || {};
    const tpl: TemplateId = templateOf(page.template).id;
    const theme: Partial<LandingTheme> = page.theme || {};
    const sections: LandingSection[] = (page.sections || [])
        .filter((s: LandingSection) => !s.hidden && (preview || hasContent(s)))
        .map((s: LandingSection) => ({ ...s, bg: hex(s.bg) }));
    const [done, setDone] = useState<{ orderId: string; total: number } | null>(null);

    const firstVariant = Array.isArray(product.variants) ? product.variants.find((v: any) => v && (v.color || v.size)) || null : null;
    const price = unitPrice(product, firstVariant);
    const listPrice = Number(firstVariant ? firstVariant.originalPrice : product.originalPrice) || 0;
    const hero = sections.find((s) => s.type === 'hero');
    const cta = hero?.data?.buttonText || DEFAULT_CTA;

    useEffect(() => {
        if (product._id && !preview) trackViewItem({ id: product._id, name: product.name, price });
    }, [product._id]); // eslint-disable-line react-hooks/exhaustive-deps

    const scrollToOrder = () => document.getElementById('order')?.scrollIntoView({ behavior: 'smooth' });
    const ctx: Ctx = { tpl, product, price, listPrice, preview, sitePhone, scrollToOrder };
    const font = fontOf(theme.font);

    let band = 0;
    return (
        <div className={`lp-root min-h-screen text-gray-900 ${theme.stickyButton === false ? '' : 'pb-20 sm:pb-0'}`} style={{ ...themeStyle(tpl, theme), background: 'var(--lp-bg)' }}>
            {font.id !== 'poppins' && <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${font.css}&display=swap`} precedence="default" />}
            <div className={tpl === 'classic' ? 'pb-6' : ''}>
                {sections.map((s) => {
                    let body: React.ReactNode;
                    if (s.type === 'hero') body = <Hero s={s} ctx={ctx} />;
                    else {
                        const index = band++;
                        const empty = preview && !hasContent(s);
                        const content = empty
                            ? <EmptySection type={s.type} />
                            : s.type === 'orderForm'
                                ? <OrderForm s={s} ctx={ctx} page={page} done={done} setDone={setDone} />
                                : React.createElement(BODY[s.type], { s, ctx });
                        body = s.type === 'orderForm' && tpl === 'classic'
                            ? <div className="mx-auto max-w-3xl px-4 py-3">{content}</div>
                            : <Frame tpl={tpl} index={index} bg={s.bg} wide={s.type === 'imageText' || s.type === 'trust'}>{content}</Frame>;
                    }
                    if (!preview) return <React.Fragment key={s.id}>{body}</React.Fragment>;
                    return (
                        <div key={s.id} id={`lp-${s.id}`} onClickCapture={() => onSelect?.(s.id)}
                            className={`relative cursor-pointer outline-offset-[-3px] transition-[outline] ${selectedId === s.id ? 'outline outline-[3px] outline-sky-500' : 'hover:outline hover:outline-2 hover:outline-dashed hover:outline-sky-400'}`}>
                            {selectedId === s.id && <span className="lp-ui absolute left-2 top-2 z-10 rounded bg-sky-500 px-2 py-0.5 text-[11px] font-semibold text-white">{sectionMeta(s.type).label}</span>}
                            {body}
                        </div>
                    );
                })}
            </div>

            {/* Phones: the order button stays in reach while scrolling */}
            {theme.stickyButton !== false && !done && (
                <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 p-3 backdrop-blur sm:hidden">
                    <button type="button" onClick={scrollToOrder} className="h-12 w-full bg-[var(--lp-accent)] text-base font-bold text-[var(--lp-accent-text)]" style={{ borderRadius: 'var(--lp-btn)' }}>
                        {cta} — {taka(price)}
                    </button>
                </div>
            )}
        </div>
    );
}

/** Preview only: where an empty section sits, so staff see it and can click to fill it. */
function EmptySection({ type }: { type: string }) {
    const m = sectionMeta(type);
    return (
        <div className="lp-ui flex flex-col items-center justify-center gap-1 border-2 border-dashed border-gray-300 bg-white/60 px-4 py-8 text-center text-gray-500" style={{ borderRadius: 'var(--lp-card)' }}>
            <span className="text-sm font-semibold text-gray-700">{m.label}</span>
            <span className="text-xs">Empty: fill it in on the left to show it. Empty sections stay off the live page.</span>
        </div>
    );
}
