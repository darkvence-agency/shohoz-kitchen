/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

/**
 * A landing page as customers see it: a slim logo bar, its sections in order drawn in its
 * template, the order form (the page's checkout) among them, and a footer. The order goes
 * through the normal guest checkout, so stock, the double-order block, the block list and
 * the delivery charge all apply as on the shop.
 *
 * The editor's live preview draws the same component with `preview`: empty sections show
 * a placeholder instead of disappearing, sections can be clicked to edit them, nothing is
 * tracked and the form does not place real orders.
 *
 * Layout: phones get one column; from `lg` up the banner, image + text, checkout and FAQ
 * split into two columns and lists become grids, so a desktop visitor sees a full page
 * rather than a phone page with wide empty margins.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
    FiCheck, FiCheckCircle, FiMinus, FiPlus, FiStar, FiPhoneCall, FiTruck, FiShield, FiRefreshCw, FiPhone, FiGift,
    FiClock, FiDollarSign, FiPlay, FiLock,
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
/** What every landing order really is: cash on delivery, delivered home, paid after a look. */
const ASSURANCES = ['ক্যাশ অন ডেলিভারি', 'হোম ডেলিভারি', 'পণ্য দেখে টাকা দিন'];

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

const percentOff = (price: number, list: number) => (list > price && list > 0 ? Math.round(((list - price) / list) * 100) : 0);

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
const tint = (pct: number, base = '#ffffff') => `color-mix(in srgb, var(--lp-primary) ${pct}%, ${base})`;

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

const R = { card: { borderRadius: 'var(--lp-card)' }, btn: { borderRadius: 'var(--lp-btn)' } };
const WIDTH = { narrow: 'max-w-3xl', medium: 'max-w-5xl', wide: 'max-w-6xl' } as const;
type Size = keyof typeof WIDTH;

function CtaButton({ children, onClick, className = '', big = false }: { children: React.ReactNode; onClick?: () => void; className?: string; big?: boolean }) {
    return (
        <button type="button" onClick={onClick}
            className={`inline-flex items-center justify-center gap-2 bg-[var(--lp-accent)] font-bold text-[var(--lp-accent-text)] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.35)] transition hover:-translate-y-0.5 hover:brightness-95 active:translate-y-0 ${big ? 'h-14 px-9 text-lg sm:h-16 sm:px-11 sm:text-xl' : 'h-12 px-7 text-base'} ${className}`}
            style={R.btn}>
            {children}
        </button>
    );
}

/** The short promises every order keeps, as a row of ticks. */
function Assurances({ className = '', light = false }: { className?: string; light?: boolean }) {
    return (
        <ul className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium ${light ? 'opacity-90' : 'opacity-75'} ${className}`}>
            {ASSURANCES.map((a) => (
                <li key={a} className="inline-flex items-center gap-1.5">
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full ${light ? 'bg-white/20' : ''}`} style={light ? undefined : { background: tint(14) }}>
                        <FiCheck size={12} className={light ? '' : 'text-[var(--lp-primary)]'} strokeWidth={3} />
                    </span>
                    {a}
                </li>
            ))}
        </ul>
    );
}

function Heading({ tpl, children, align = 'center', className = '' }: { tpl: TemplateId; children: React.ReactNode; align?: 'left' | 'center'; className?: string }) {
    if (!children) return null;
    const a = align === 'center' ? 'text-center' : 'text-left';
    if (tpl === 'bold') {
        return (
            <div className={`mb-8 sm:mb-10 ${a} ${className}`}>
                <h2 className="text-[26px] font-extrabold leading-[1.3] sm:text-4xl">{children}</h2>
                <span className={`mt-4 block h-1.5 w-16 rounded-full bg-[var(--lp-accent)] ${align === 'center' ? 'mx-auto' : ''}`} />
            </div>
        );
    }
    if (tpl === 'story') {
        return <h2 className={`mb-8 text-[28px] font-bold leading-[1.25] tracking-tight sm:mb-10 sm:text-[42px] ${a} ${className}`}>{children}</h2>;
    }
    return <h2 className={`mb-6 text-2xl font-bold leading-[1.3] tracking-tight sm:mb-8 sm:text-[32px] ${a} ${className}`}>{children}</h2>;
}

/**
 * One section's frame in the template: a white card on a soft page (Classic) or a
 * full-width band (Bold Offer, Story). A section's own background replaces the template's.
 */
function Frame({ tpl, index, bg, size, children, band }: {
    tpl: TemplateId; index: number; bg: string; size: Size; children: React.ReactNode;
    /** Bold Offer / Story: this band's own background instead of the alternating one. */
    band?: string;
}) {
    const own: React.CSSProperties = bg ? { background: bg, color: textOn(bg) } : {};
    if (tpl === 'classic') {
        return (
            <div className="mx-auto max-w-5xl px-4 py-2.5 sm:px-6 sm:py-3">
                <div className="bg-white px-5 py-8 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] ring-1 ring-black/[0.05] sm:px-12 sm:py-12" style={{ ...R.card, ...own }}>
                    <div className={size === 'narrow' ? 'mx-auto max-w-3xl' : ''}>{children}</div>
                </div>
            </div>
        );
    }
    const alt = tpl === 'bold'
        ? (index % 2 ? 'var(--lp-bg)' : '#ffffff')
        : (index % 2 ? tint(5) : 'var(--lp-bg)');
    return (
        <div style={{ background: band || alt, ...own }}>
            <div className={`mx-auto ${WIDTH[size]} px-4 py-14 sm:px-6 sm:py-20`}>{children}</div>
        </div>
    );
}

/* ─── Sections ──────────────────────────────────────────── */

function Price({ ctx, size = 'lg', align = 'start' }: { ctx: Ctx; size?: 'lg' | 'xl'; align?: 'start' | 'center' }) {
    const off = percentOff(ctx.price, ctx.listPrice);
    return (
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${align === 'center' ? 'justify-center' : 'justify-center lg:justify-start'}`}>
            <span className={`font-extrabold leading-none tracking-tight ${size === 'xl' ? 'text-[44px] sm:text-6xl' : 'text-4xl sm:text-[44px]'}`}>{taka(ctx.price)}</span>
            {off > 0 && (
                <span className="flex flex-col leading-tight">
                    <span className="text-base line-through opacity-50 sm:text-lg">{taka(ctx.listPrice)}</span>
                    <span className="text-xs font-semibold opacity-70">সাশ্রয় {taka(ctx.listPrice - ctx.price)}</span>
                </span>
            )}
        </div>
    );
}

/** The product photo with a "% off" sticker on its corner. */
function HeroImage({ src, alt, off, framed, tilt = false }: { src: string; alt: string; off: number; framed: 'white' | 'tint'; tilt?: boolean }) {
    return (
        <div className={`relative mx-auto w-full max-w-[520px] ${tilt ? 'lg:rotate-[1.5deg]' : ''}`}>
            <div className={`overflow-hidden p-3 sm:p-4 ${framed === 'white' ? 'bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.45)]' : 'shadow-[0_24px_48px_-24px_rgba(16,24,40,0.25)] ring-1 ring-black/[0.04]'}`}
                style={{ ...R.card, ...(framed === 'tint' ? { background: '#fff' } : {}) }}>
                <img src={src} alt={alt} className="aspect-square w-full object-cover" style={{ borderRadius: 'calc(var(--lp-card) - 6px)' }} />
            </div>
            {off > 0 && (
                <span className="absolute -right-2 -top-3 flex h-[76px] w-[76px] rotate-12 flex-col items-center justify-center rounded-full bg-[var(--lp-accent)] text-center font-extrabold leading-none text-[var(--lp-accent-text)] shadow-lg ring-4 ring-white sm:-right-4 sm:-top-4 sm:h-24 sm:w-24">
                    <span className="text-2xl sm:text-3xl">{off}%</span>
                    <span className="mt-0.5 text-xs sm:text-sm">ছাড়</span>
                </span>
            )}
        </div>
    );
}

function Hero({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const d = s.data;
    const image = d.image || ctx.product.thumbnail;
    const headline = d.headline || ctx.product.name;
    const cta = d.buttonText || DEFAULT_CTA;
    const off = d.showPrice !== false ? percentOff(ctx.price, ctx.listPrice) : 0;
    const badges = d.showBadges !== false;
    const own: React.CSSProperties = s.bg ? { background: s.bg, color: textOn(s.bg) } : {};

    // Classic and Bold Offer: headline, photo, then price and button on a phone; on a wide
    // screen the photo moves to the right and the words stack on the left.
    const split = (dark: boolean) => (
        <div className="mx-auto grid max-w-6xl items-center gap-x-14 gap-y-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
            <div className="text-center lg:col-start-1 lg:row-start-1 lg:self-end lg:text-left">
                {d.offerText && (dark
                    ? <p className="mb-5 inline-block -rotate-1 bg-[var(--lp-accent)] px-4 py-1.5 text-sm font-extrabold text-[var(--lp-accent-text)] shadow-md sm:text-base" style={R.btn}>{d.offerText}</p>
                    : <p className="mb-5 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold text-[var(--lp-primary)]" style={{ background: tint(12) }}><span className="h-1.5 w-1.5 rounded-full bg-[var(--lp-primary)]" />{d.offerText}</p>)}
                <h1 className={`font-extrabold leading-[1.22] tracking-tight ${dark ? 'text-[34px] sm:text-5xl lg:text-[56px]' : 'text-[30px] sm:text-[44px] lg:text-[52px]'}`}>{headline}</h1>
                {d.subheadline && <p className={`mx-auto mt-5 max-w-xl whitespace-pre-line text-lg leading-relaxed lg:mx-0 ${dark ? 'opacity-85' : 'opacity-70'}`}>{d.subheadline}</p>}
            </div>
            {image && (
                <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
                    <HeroImage src={image} alt={ctx.product.name || ''} off={off} framed={dark ? 'white' : 'tint'} tilt={dark} />
                </div>
            )}
            <div className="text-center lg:col-start-1 lg:row-start-2 lg:self-start lg:text-left">
                {d.showPrice !== false && <div className={dark ? '' : 'text-[var(--lp-primary)]'}><Price ctx={ctx} size={dark ? 'xl' : 'lg'} /></div>}
                <CtaButton big onClick={ctx.scrollToOrder} className={`mt-7 w-full sm:w-auto ${dark ? 'animate-[lp-nudge_2.2s_ease-in-out_infinite]' : ''}`}>{cta}</CtaButton>
                {badges && <Assurances light={dark} className="mt-6 justify-center lg:justify-start" />}
            </div>
        </div>
    );

    if (ctx.tpl === 'bold') {
        return (
            <section className="relative overflow-hidden text-[var(--lp-primary-text)]"
                style={s.bg ? own : { background: 'radial-gradient(1200px 500px at 85% 20%, color-mix(in srgb, var(--lp-primary) 70%, #fff) 0%, transparent 60%), linear-gradient(150deg, var(--lp-primary), color-mix(in srgb, var(--lp-primary) 55%, #000))' }}>
                {split(true)}
            </section>
        );
    }

    if (ctx.tpl === 'story') {
        return (
            <section style={s.bg ? own : { background: 'var(--lp-bg)' }}>
                <div className="mx-auto max-w-4xl px-4 pb-10 pt-12 text-center sm:px-6 sm:pt-20">
                    {d.offerText && <p className="mb-5 text-sm font-bold uppercase tracking-[0.18em] text-[var(--lp-primary)]">{d.offerText}</p>}
                    <h1 className="text-[34px] font-bold leading-[1.18] tracking-tight sm:text-[52px] lg:text-[64px]">{headline}</h1>
                    {d.subheadline && <p className="mx-auto mt-6 max-w-2xl whitespace-pre-line text-lg leading-relaxed opacity-70 sm:text-xl">{d.subheadline}</p>}
                    <div className="mt-8 flex flex-col items-center justify-center gap-5 sm:flex-row sm:gap-7">
                        {d.showPrice !== false && <Price ctx={ctx} align="center" />}
                        <CtaButton big onClick={ctx.scrollToOrder} className="w-full sm:w-auto">{cta}</CtaButton>
                    </div>
                    {badges && <Assurances className="mt-7 justify-center" />}
                </div>
                {image && (
                    <div className="mx-auto max-w-6xl px-4 pb-14 sm:px-6 sm:pb-20">
                        <div className="relative overflow-hidden p-4 sm:p-8" style={{ ...R.card, background: tint(7) }}>
                            <img src={image} alt={ctx.product.name || ''} className="mx-auto aspect-[4/3] w-full max-w-3xl object-cover sm:aspect-[16/9]" style={{ borderRadius: 'calc(var(--lp-card) - 4px)' }} />
                            {off > 0 && <span className="absolute left-6 top-6 rounded-full bg-[var(--lp-accent)] px-3.5 py-1.5 text-sm font-bold text-[var(--lp-accent-text)] shadow sm:left-10 sm:top-10">{off}% ছাড়</span>}
                        </div>
                    </div>
                )}
            </section>
        );
    }

    return (
        <section style={s.bg ? own : { background: `linear-gradient(180deg, ${tint(9)} 0%, var(--lp-bg) 100%)` }}>
            {split(false)}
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
        <div className="flex flex-col items-center justify-center gap-5 sm:flex-row sm:gap-8">
            {s.data.heading && <p className="flex items-center gap-2 text-lg font-bold sm:text-2xl"><FiClock className="text-[var(--lp-primary)]" /> {s.data.heading}</p>}
            <div className="flex gap-2 sm:gap-3" aria-label="Offer ends in">
                {parts.map(([n, label]) => (
                    <div key={label} className={`w-[70px] py-3 text-center sm:w-[84px] ${dark ? 'bg-gray-900 text-white shadow-lg' : 'text-gray-900 ring-1 ring-black/5'}`}
                        style={{ ...R.btn, ...(dark ? {} : { background: tint(8) }) }}>
                        <div className={`text-[28px] font-extrabold leading-none tabular-nums sm:text-4xl ${dark ? 'text-[var(--lp-accent)]' : 'text-[var(--lp-primary)]'}`}>{left === null ? '--' : String(n).padStart(2, '0')}</div>
                        <div className="mt-1.5 text-xs opacity-70">{label}</div>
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
                <div className="relative w-full overflow-hidden bg-black pt-[56.25%] shadow-[0_24px_48px_-20px_rgba(0,0,0,0.45)]" style={R.card}>
                    <iframe src={src} title="Product video" className="absolute inset-0 h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
                </div>
            ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 bg-gray-900/90 text-white/70" style={R.card}>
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
                <div className={`grid gap-4 sm:grid-cols-2 ${items.length >= 4 && items.length % 3 !== 0 ? 'lg:grid-cols-4' : items.length >= 3 ? 'lg:grid-cols-3' : ''}`}>
                    {items.map((b, i) => (
                        <div key={i} className="flex flex-col gap-4 bg-white p-6 text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.04)] ring-1 ring-black/[0.06]" style={R.card}>
                            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--lp-accent)] text-[var(--lp-accent-text)] shadow-sm"><FiCheck size={20} strokeWidth={3} /></span>
                            <span className="text-[17px] font-semibold leading-snug">{b}</span>
                        </div>
                    ))}
                </div>
            </>
        );
    }
    return (
        <>
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            <ul className="mx-auto grid max-w-4xl gap-x-10 gap-y-4 sm:grid-cols-2">
                {items.map((b, i) => (
                    <li key={i} className="flex items-start gap-3.5 text-base leading-relaxed sm:text-lg">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--lp-primary)]" style={{ background: tint(13) }}><FiCheck size={15} strokeWidth={3} /></span>
                        <span>{b}</span>
                    </li>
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
            <div className={`grid gap-3 sm:gap-4 ${s.data.columns === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
                {images.map((src, i) => (
                    <div key={i} className="overflow-hidden bg-white ring-1 ring-black/[0.06]" style={R.btn}>
                        <img src={src} alt="" className="aspect-square w-full object-cover transition duration-500 hover:scale-105" loading="lazy" />
                    </div>
                ))}
            </div>
        </>
    );
}

function TextBlock({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const center = s.data.align === 'center';
    return (
        <div className={`mx-auto max-w-3xl ${center ? 'text-center' : ''}`}>
            <Heading tpl={ctx.tpl} align={center ? 'center' : 'left'}>{s.data.heading}</Heading>
            {s.data.body && <p className="whitespace-pre-line text-base leading-8 opacity-75 sm:text-lg sm:leading-9">{s.data.body}</p>}
        </div>
    );
}

function ImageText({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const d = s.data;
    return (
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
            {d.image && (
                <div className={`overflow-hidden bg-white shadow-[0_24px_48px_-24px_rgba(16,24,40,0.3)] ring-1 ring-black/[0.05] ${d.imageSide === 'right' ? 'lg:order-2' : ''}`} style={R.card}>
                    <img src={d.image} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
                </div>
            )}
            <div className={d.image ? '' : 'mx-auto max-w-3xl text-center lg:col-span-2'}>
                <Heading tpl={ctx.tpl} align={d.image ? 'left' : 'center'} className="!mb-5">{d.heading}</Heading>
                {d.body && <p className="whitespace-pre-line text-base leading-8 opacity-75 sm:text-lg sm:leading-9">{d.body}</p>}
                {d.buttonText && <CtaButton onClick={ctx.scrollToOrder} className="mt-7">{d.buttonText}</CtaButton>}
            </div>
        </div>
    );
}

function Reviews({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const items: any[] = (s.data.items || []).filter((r: any) => r && (String(r.text || '').trim() || String(r.name || '').trim() || r.image));
    return (
        <>
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            <div className={`grid gap-5 ${items.length > 1 ? 'md:grid-cols-2' : 'mx-auto max-w-xl'} ${items.length >= 3 ? 'lg:grid-cols-3' : ''}`}>
                {items.map((r, i) => (
                    <figure key={i} className="relative flex flex-col bg-white p-6 text-gray-800 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-16px_rgba(16,24,40,0.12)] ring-1 ring-black/[0.06] sm:p-7" style={R.card}>
                        <span aria-hidden className="absolute right-6 top-3 font-serif text-7xl leading-none text-[var(--lp-primary)] opacity-15">&ldquo;</span>
                        {r.image && <img src={r.image} alt="" className="mb-4 max-h-72 w-full object-contain" style={R.btn} loading="lazy" />}
                        <div className="flex items-center gap-0.5 text-amber-400">{Array.from({ length: r.rating || 5 }).map((_, j) => <FiStar key={j} fill="currentColor" size={16} />)}</div>
                        {r.text && <blockquote className="mt-3 flex-1 text-[15px] leading-7 text-gray-700 sm:text-base">{r.text}</blockquote>}
                        {r.name && (
                            <figcaption className="mt-5 flex items-center gap-3 border-t border-gray-100 pt-4">
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--lp-primary)] text-sm font-bold text-[var(--lp-primary-text)]">{String(r.name).trim().charAt(0)}</span>
                                <span className="text-sm font-semibold text-gray-900">{r.name}</span>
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
    const list = (
        <div className="space-y-3">
            {items.map((f, i) => (
                <details key={i} className="group bg-white px-5 py-4 text-gray-800 ring-1 ring-black/[0.07] transition open:shadow-[0_8px_24px_-12px_rgba(16,24,40,0.15)] sm:px-6" style={R.btn}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold sm:text-[17px]">
                        {f.question}
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--lp-primary)] transition group-open:rotate-45" style={{ background: tint(12) }}><FiPlus size={15} strokeWidth={2.5} /></span>
                    </summary>
                    {f.answer && <p className="mt-3 whitespace-pre-line pr-8 leading-7 text-gray-600">{f.answer}</p>}
                </details>
            ))}
        </div>
    );
    if (ctx.tpl === 'classic') return <div className="mx-auto max-w-3xl"><Heading tpl={ctx.tpl}>{s.data.heading}</Heading>{list}</div>;
    // Wide screens: the heading on the left, the questions on the right.
    return (
        <div className="grid gap-x-16 lg:grid-cols-[1fr_1.7fr]">
            <div className="lg:pt-2"><Heading tpl={ctx.tpl} align="left" className="lg:sticky lg:top-24">{s.data.heading}</Heading></div>
            {list}
        </div>
    );
}

const TRUST_ICON: Record<string, React.ComponentType<{ size?: number }>> = {
    truck: FiTruck, cash: FiDollarSign, shield: FiShield, refresh: FiRefreshCw, phone: FiPhone, star: FiStar, gift: FiGift, clock: FiClock,
};

function Trust({ s, ctx }: { s: LandingSection; ctx: Ctx }) {
    const items: any[] = (s.data.items || []).filter((t: any) => t && (String(t.title || '').trim() || String(t.text || '').trim()));
    const cols = items.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : items.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
    return (
        <>
            <Heading tpl={ctx.tpl}>{s.data.heading}</Heading>
            <div className={`grid gap-4 ${cols}`}>
                {items.map((t, i) => {
                    const Icon = TRUST_ICON[t.icon] || FiShield;
                    return (
                        <div key={i} className="flex items-center gap-4 bg-white p-5 text-gray-800 ring-1 ring-black/[0.06] sm:flex-col sm:p-7 sm:text-center" style={R.card}>
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[var(--lp-primary)]" style={{ background: tint(11) }}><Icon size={24} /></span>
                            <div>
                                {t.title && <p className="text-[17px] font-bold">{t.title}</p>}
                                {t.text && <p className="mt-1 text-sm leading-relaxed text-gray-500">{t.text}</p>}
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
        <div className="mx-auto max-w-2xl text-center">
            <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full text-[var(--lp-primary)]" style={{ background: tint(12) }}><FiPhoneCall size={26} /></span>
            <Heading tpl={ctx.tpl} className="!mb-3">{s.data.heading}</Heading>
            {s.data.text && <p className="mb-7 whitespace-pre-line text-lg opacity-70">{s.data.text}</p>}
            {href ? (
                <a href={href} className="inline-flex h-14 items-center gap-3 bg-[var(--lp-primary)] px-8 text-lg font-bold text-[var(--lp-primary-text)] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.35)] transition hover:-translate-y-0.5" style={R.btn}>
                    <FiPhoneCall /> {s.data.buttonText || 'কল করুন'} <span className="tabular-nums opacity-90">{phone}</span>
                </a>
            ) : (
                ctx.preview && <p className="lp-ui text-sm opacity-60">No phone number yet: add one here or in Site content → Contact.</p>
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
    const off = percentOff(price, listPrice);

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

    const field = 'h-12 w-full border border-gray-200 bg-gray-50/60 px-4 text-base text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[var(--lp-primary)] focus:bg-white focus:ring-4 focus:ring-[color-mix(in_srgb,var(--lp-primary)_15%,transparent)]';
    const label = 'mb-1.5 block text-sm font-semibold text-gray-700';

    if (done) {
        return (
            <div id="order" className="mx-auto max-w-xl scroll-mt-24 bg-white px-6 py-12 text-center text-gray-900 shadow-[0_30px_60px_-30px_rgba(16,24,40,0.35)] ring-1 ring-black/[0.06]" style={R.card}>
                <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-500"><FiCheckCircle size={44} /></span>
                <h2 className="mt-5 text-2xl font-bold sm:text-3xl">ধন্যবাদ! অর্ডার হয়েছে</h2>
                <p className="mt-3 text-gray-600">অর্ডার নম্বর <b className="text-gray-900">{done.orderId}</b> · মোট <b className="text-gray-900">{taka(done.total)}</b> (ক্যাশ অন ডেলিভারি)</p>
                <p className="mt-1 text-gray-600">অর্ডার নিশ্চিত করতে আমরা শীঘ্রই আপনাকে কল করব।</p>
            </div>
        );
    }

    return (
        <div id="order" className="mx-auto grid max-w-5xl scroll-mt-24 overflow-hidden bg-white text-gray-900 shadow-[0_30px_70px_-30px_rgba(16,24,40,0.4)] ring-1 ring-black/[0.06] lg:grid-cols-[0.9fr_1.1fr]" style={R.card}>
            {/* Left: what is being bought (a compact row on phones) */}
            <aside className="p-5 sm:p-8 lg:p-10" style={{ background: tint(6) }}>
                <p className="hidden text-sm font-bold uppercase tracking-[0.14em] text-[var(--lp-primary)] lg:block">আপনার অর্ডার</p>
                {image && (
                    <div className="relative mt-5 hidden overflow-hidden bg-white p-3 ring-1 ring-black/[0.05] lg:block" style={R.card}>
                        <img src={image} alt="" className="aspect-square w-full object-cover" style={{ borderRadius: 'calc(var(--lp-card) - 6px)' }} />
                        {off > 0 && <span className="absolute left-5 top-5 rounded-full bg-[var(--lp-accent)] px-3 py-1 text-sm font-bold text-[var(--lp-accent-text)] shadow">{off}% ছাড়</span>}
                    </div>
                )}
                <div className="flex items-center gap-4 lg:mt-6 lg:block">
                    {image && <img src={image} alt="" className="h-20 w-20 shrink-0 bg-white object-cover ring-1 ring-black/5 lg:hidden" style={R.btn} />}
                    <div className="min-w-0">
                        <p className="text-base font-bold leading-snug sm:text-lg">{product.name || 'Product'}</p>
                        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
                            <span className="text-2xl font-extrabold text-[var(--lp-primary)]">{taka(price)}</span>
                            {off > 0 && <span className="text-sm text-gray-400 line-through">{taka(listPrice)}</span>}
                        </p>
                    </div>
                </div>
                <ul className="mt-6 hidden space-y-3 border-t border-black/[0.06] pt-6 text-sm text-gray-700 lg:block">
                    <li className="flex items-start gap-2.5"><FiDollarSign className="mt-0.5 shrink-0 text-[var(--lp-primary)]" /> ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে টাকা দিন</li>
                    <li className="flex items-start gap-2.5"><FiTruck className="mt-0.5 shrink-0 text-[var(--lp-primary)]" /> সারা দেশে হোম ডেলিভারি</li>
                    <li className="flex items-start gap-2.5"><FiPhone className="mt-0.5 shrink-0 text-[var(--lp-primary)]" /> অর্ডার নিশ্চিত করতে আমরা কল করব</li>
                </ul>
            </aside>

            {/* Right: the form */}
            <form onSubmit={submit} onFocus={onFormFocus} noValidate className="p-5 sm:p-8 lg:p-10">
                <h2 className="text-xl font-bold leading-snug sm:text-2xl">{s.data.heading || 'অর্ডার করতে নিচের ফর্মটি পূরণ করুন'}</h2>
                <p className="mt-1 text-sm text-gray-500">শুধু নাম, মোবাইল নম্বর আর ঠিকানা দিলেই হবে।</p>

                {variants.length > 0 && (
                    <div className="mt-6">
                        <p className={label}>পছন্দ করুন</p>
                        <div className="flex flex-wrap gap-2">
                            {variants.map((v, i) => (
                                <button key={i} type="button" onClick={() => setVariantIdx(i)} disabled={!(Number(v.stock) > 0)}
                                    className={`border px-4 py-2 text-sm font-medium transition ${i === variantIdx ? 'border-[var(--lp-primary)] bg-[var(--lp-primary)] text-[var(--lp-primary-text)]' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'} disabled:opacity-40`}
                                    style={R.btn}>
                                    {[v.color, v.size].filter(Boolean).join(' / ')}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <div className="mt-6 space-y-4">
                    <div>
                        <label className={label} htmlFor="lp-name">আপনার নাম</label>
                        <input id="lp-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="যেমন: মো. করিম" autoComplete="name" className={field} style={R.btn} />
                    </div>
                    <div>
                        <label className={label} htmlFor="lp-phone">মোবাইল নম্বর</label>
                        <input id="lp-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" autoComplete="tel" className={field} style={R.btn} />
                    </div>
                    <div>
                        <label className={label} htmlFor="lp-address">সম্পূর্ণ ঠিকানা</label>
                        <textarea id="lp-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="বাসা/রোড, এলাকা, থানা, জেলা" rows={3} autoComplete="street-address"
                            className={`${field} h-auto py-3`} style={R.btn} />
                    </div>
                </div>

                <div className="mt-5 flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-700">পরিমাণ</span>
                    <div className="flex items-center overflow-hidden ring-1 ring-gray-200" style={R.btn}>
                        <button type="button" aria-label="কমান" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-10 w-11 items-center justify-center bg-white text-gray-600 hover:bg-gray-50"><FiMinus /></button>
                        <span className="w-10 text-center text-base font-bold tabular-nums">{qty}</span>
                        <button type="button" aria-label="বাড়ান" onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))} className="flex h-10 w-11 items-center justify-center bg-white text-gray-600 hover:bg-gray-50"><FiPlus /></button>
                    </div>
                </div>

                <div className="mt-5 space-y-2.5 bg-gray-50 px-5 py-4 text-sm" style={R.btn}>
                    <div className="flex justify-between gap-3"><span className="text-gray-600">{product.name} × {qty}</span><span className="font-medium tabular-nums">{taka(subtotal)}</span></div>
                    <div className="flex justify-between"><span className="text-gray-600">ডেলিভারি চার্জ</span><span className="font-medium tabular-nums">{shipping === null ? '—' : shipping === 0 ? 'ফ্রি' : taka(shipping)}</span></div>
                    <div className="flex items-baseline justify-between border-t border-gray-200 pt-3"><span className="text-base font-bold">সর্বমোট</span><span className="text-2xl font-extrabold tabular-nums text-[var(--lp-primary)]">{taka(total)}</span></div>
                </div>

                {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700 ring-1 ring-red-100">{error}</p>}

                <button type="submit" disabled={submitting || stock <= 0}
                    className="mt-5 flex h-14 w-full items-center justify-center gap-2 bg-[var(--lp-accent)] text-lg font-bold text-[var(--lp-accent-text)] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.4)] transition hover:brightness-95 disabled:opacity-50"
                    style={R.btn}>
                    {stock <= 0 ? 'স্টক শেষ' : submitting ? 'অর্ডার হচ্ছে…' : <>{s.data.buttonText || 'অর্ডার কনফার্ম করুন'} — {taka(total)}</>}
                </button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-gray-500"><FiLock size={12} /> {s.data.note || 'পণ্য হাতে পেয়ে টাকা দিন (ক্যাশ অন ডেলিভারি)'}</p>
            </form>
        </div>
    );
}

/* ─── Page ──────────────────────────────────────────────── */

const BODY: Record<string, React.ComponentType<{ s: LandingSection; ctx: Ctx }>> = {
    countdown: Countdown, video: Video, benefits: Benefits, gallery: Gallery, text: TextBlock, imageText: ImageText,
    reviews: Reviews, faq: Faq, trust: Trust, call: CallBlock,
};

/** How wide each section runs (Classic draws them all as same-width cards). */
const SIZE: Record<string, Size> = {
    countdown: 'narrow', video: 'medium', benefits: 'medium', gallery: 'medium', text: 'narrow', imageText: 'wide',
    reviews: 'wide', faq: 'wide', trust: 'medium', call: 'narrow', orderForm: 'wide',
};

export interface LandingBrand { name?: string; logo?: string }

export default function LandingView({ page, preview = false, sitePhone = '', brand = {}, selectedId, onSelect }: {
    page: any;
    preview?: boolean;
    sitePhone?: string;
    /** The shop's name and logo, for the bar at the top and the footer. */
    brand?: LandingBrand;
    selectedId?: string;
    onSelect?: (id: string) => void;
}) {
    const product = page.product || {};
    const tpl: TemplateId = templateOf(page.template).id;
    const theme: Partial<LandingTheme> = page.theme || {};
    const sections: LandingSection[] = (page.sections || [])
        .filter((s: LandingSection) => !s.hidden && (preview || hasContent(s)))
        // A Call section with no number anywhere has nothing to offer a customer.
        .filter((s: LandingSection) => preview || s.type !== 'call' || !!telHref(String(s.data?.phone || sitePhone || '')))
        .map((s: LandingSection) => ({ ...s, bg: hex(s.bg) }));
    const [done, setDone] = useState<{ orderId: string; total: number } | null>(null);

    const firstVariant = Array.isArray(product.variants) ? product.variants.find((v: any) => v && (v.color || v.size)) || null : null;
    const price = unitPrice(product, firstVariant);
    const listPrice = Number(firstVariant ? firstVariant.originalPrice : product.originalPrice) || 0;
    const hero = sections.find((s) => s.type === 'hero');
    const cta = hero?.data?.buttonText || DEFAULT_CTA;
    const sticky = theme.stickyButton !== false;

    useEffect(() => {
        if (product._id && !preview) trackViewItem({ id: product._id, name: product.name, price });
    }, [product._id]); // eslint-disable-line react-hooks/exhaustive-deps

    const scrollToOrder = () => document.getElementById('order')?.scrollIntoView({ behavior: 'smooth' });
    const ctx: Ctx = { tpl, product, price, listPrice, preview, sitePhone, scrollToOrder };
    const font = fontOf(theme.font);
    const logo = brand.logo || '/logo.svg';

    let band = 0;
    return (
        <div className={`lp-root min-h-screen text-gray-900 antialiased ${sticky ? 'pb-20 sm:pb-0' : ''}`} style={{ ...themeStyle(tpl, theme), background: 'var(--lp-bg)' }}>
            {font.id !== 'poppins' && <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${font.css}&display=swap`} precedence="default" />}

            {theme.showHeader !== false && (
                <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/90 backdrop-blur">
                    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                        <img src={logo} alt={brand.name || ''} className="h-8 w-auto max-w-[160px] object-contain sm:h-9" />
                        <button type="button" onClick={scrollToOrder}
                            className={`${sticky ? 'hidden sm:inline-flex' : 'inline-flex'} h-10 items-center gap-2 bg-[var(--lp-accent)] px-5 text-sm font-bold text-[var(--lp-accent-text)] shadow-sm transition hover:brightness-95`} style={R.btn}>
                            {cta}
                        </button>
                    </div>
                </header>
            )}

            <main className={tpl === 'classic' ? 'pb-10' : ''}>
                {sections.map((s) => {
                    let body: React.ReactNode;
                    if (s.type === 'hero') body = <Hero s={s} ctx={ctx} />;
                    else {
                        const index = band++;
                        const empty = preview && !hasContent(s);
                        const size = SIZE[s.type] || 'medium';
                        const content = empty
                            ? <EmptySection type={s.type} />
                            : s.type === 'orderForm'
                                ? <OrderForm s={s} ctx={ctx} page={page} done={done} setDone={setDone} />
                                : React.createElement(BODY[s.type], { s, ctx });
                        if (s.type === 'orderForm') {
                            // The checkout is its own card; Bold Offer sets it on a band of its colour so it stands out.
                            body = tpl === 'classic'
                                ? <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">{content}</div>
                                : <Frame tpl={tpl} index={index} bg={s.bg} size={size}
                                    band={tpl === 'bold' ? 'linear-gradient(160deg, var(--lp-primary), color-mix(in srgb, var(--lp-primary) 60%, #000))' : tint(7)}>{content}</Frame>;
                        } else {
                            body = <Frame tpl={tpl} index={index} bg={s.bg} size={size}>{content}</Frame>;
                        }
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
            </main>

            <footer className="border-t border-black/[0.06] bg-white">
                <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-gray-500 sm:flex-row sm:px-6">
                    <img src={logo} alt={brand.name || ''} className="h-7 w-auto max-w-[140px] object-contain opacity-80" />
                    <p>© {new Date().getFullYear()} {brand.name}। সর্বস্বত্ব সংরক্ষিত।</p>
                </div>
            </footer>

            {/* Phones: the order button stays in reach while scrolling */}
            {sticky && !done && (
                <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.06] bg-white/95 p-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.15)] backdrop-blur sm:hidden">
                    <button type="button" onClick={scrollToOrder} className="flex h-12 w-full items-center justify-center gap-2 bg-[var(--lp-accent)] text-base font-bold text-[var(--lp-accent-text)]" style={R.btn}>
                        {cta} <span className="opacity-80">·</span> {taka(price)}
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
        <div className="lp-ui flex flex-col items-center justify-center gap-1 border-2 border-dashed border-gray-300 bg-white/60 px-4 py-8 text-center text-gray-500" style={R.card}>
            <span className="text-sm font-semibold text-gray-700">{m.label}</span>
            <span className="text-xs">Empty: fill it in on the left to show it. Empty sections stay off the live page.</span>
        </div>
    );
}
