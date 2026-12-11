/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
"use client";

/**
 * A landing page as customers see it: the sections staff filled in, then the order form.
 * The order goes through the normal guest checkout, so stock, the double-order block, the
 * block list and the delivery charge all apply as on the shop.
 */
import React, { useEffect, useRef, useState } from 'react';
import { FiCheckCircle, FiMinus, FiPlus, FiStar, FiPhoneCall } from 'react-icons/fi';
import { trackBeginCheckout, trackPurchase, trackViewItem, type TrackItem } from '@/lib/marketing';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const taka = (n: number) => `৳${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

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
    if (/facebook\.com|fb\.watch/i.test(url)) return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`;
    return '';
}

/** 01XXXXXXXXX from what the customer typed (+880…, spaces, dashes), or '' when it is not a mobile number. */
function bdMobile(raw: string): string {
    let d = raw.replace(/\D/g, '');
    if (d.startsWith('880')) d = d.slice(2);
    if (d.length === 10 && d.startsWith('1')) d = `0${d}`;
    return /^01[3-9]\d{8}$/.test(d) ? d : '';
}

function Countdown({ endsAt }: { endsAt: string }) {
    const end = new Date(endsAt).getTime();
    // Unknown until the browser runs it: the server's clock would not match the
    // browser's second, and React would throw the page's HTML away.
    const [now, setNow] = useState<number | null>(null);
    useEffect(() => {
        const tick = () => setNow(Date.now());
        const first = setTimeout(tick, 0);
        const t = setInterval(tick, 1000);
        return () => { clearTimeout(first); clearInterval(t); };
    }, []);
    if (now === null) return <div className="mt-4 h-[58px]" aria-hidden />;
    const left = Math.max(0, end - now);
    if (!left) return null;
    const parts = [
        [Math.floor(left / 86400000), 'দিন'],
        [Math.floor(left / 3600000) % 24, 'ঘণ্টা'],
        [Math.floor(left / 60000) % 60, 'মিনিট'],
        [Math.floor(left / 1000) % 60, 'সেকেন্ড'],
    ] as const;
    return (
        <div className="mt-4 flex justify-center gap-2" aria-label="Offer ends in">
            {parts.map(([n, label]) => (
                <div key={label} className="min-w-[64px] rounded-lg bg-white/90 px-2 py-2 text-center shadow-sm">
                    <div className="text-2xl font-bold text-[var(--color-primary)]">{String(n).padStart(2, '0')}</div>
                    <div className="text-[11px] text-gray-500">{label}</div>
                </div>
            ))}
        </div>
    );
}

export default function LandingView({ page }: { page: any }) {
    const product = page.product || {};
    const variants: any[] = Array.isArray(product.variants) ? product.variants.filter((v: any) => v && (v.color || v.size)) : [];
    const [variantIdx, setVariantIdx] = useState(0);
    const variant = variants.length ? variants[variantIdx] : null;
    const [qty, setQty] = useState(1);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [address, setAddress] = useState('');
    const [shipping, setShipping] = useState<number | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [done, setDone] = useState<{ orderId: string; total: number } | null>(null);
    const startedRef = useRef(false);

    const price = unitPrice(product, variant);
    const listPrice = Number(variant ? variant.originalPrice : product.originalPrice) || 0;
    const stock = Number(variant ? variant.stock : product.stock) || 0;
    const subtotal = price * qty;
    const total = subtotal + (shipping ?? 0);
    const cta = page.ctaText || 'এখনই অর্ডার করুন';
    const images: string[] = page.gallery?.length ? page.gallery : (product.images || []);
    const video = embedUrl(page.videoUrl);
    const trackItem: TrackItem = { id: product._id, name: product.name, price, quantity: qty };

    useEffect(() => { if (product._id) trackViewItem({ id: product._id, name: product.name, price }); }, [product._id]); // eslint-disable-line react-hooks/exhaustive-deps

    // The delivery charge for this order, from the same quote the shop's checkout uses.
    useEffect(() => {
        let gone = false;
        fetch(`${API}/shipping/quote?subtotal=${subtotal}&productIds=${product._id}`)
            .then((r) => r.json())
            .then((j) => { if (!gone) setShipping(Number(j?.data?.shippingCost ?? 0)); })
            .catch(() => { if (!gone) setShipping(null); });
        return () => { gone = true; };
    }, [subtotal, product._id]);

    const scrollToOrder = () => document.getElementById('order')?.scrollIntoView({ behavior: 'smooth' });
    const onFormFocus = () => {
        if (startedRef.current) return;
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

    return (
        <div className="bg-gray-50 pb-20 text-gray-900 sm:pb-0">
            {/* Banner */}
            <section className="bg-gradient-to-b from-[var(--color-primary-lightest,#fff7ed)] to-white">
                <div className="mx-auto max-w-3xl px-4 pb-8 pt-8 text-center">
                    {page.offerText && <p className="mx-auto mb-3 inline-block rounded-full bg-[var(--color-primary)] px-4 py-1 text-sm font-semibold text-white">{page.offerText}</p>}
                    <h1 className="text-2xl font-extrabold leading-snug sm:text-4xl">{page.headline || product.name}</h1>
                    {page.subheadline && <p className="mx-auto mt-3 max-w-2xl whitespace-pre-line text-base text-gray-600 sm:text-lg">{page.subheadline}</p>}
                    {(page.heroImage || product.thumbnail) && (
                        <img src={page.heroImage || product.thumbnail} alt={product.name || ''} className="mx-auto mt-6 max-h-[420px] w-full rounded-2xl object-contain" />
                    )}
                    <div className="mt-5 flex items-baseline justify-center gap-3">
                        <span className="text-3xl font-extrabold text-[var(--color-primary)]">{taka(price)}</span>
                        {listPrice > price && <span className="text-lg text-gray-400 line-through">{taka(listPrice)}</span>}
                    </div>
                    {page.offerEndsAt && <Countdown endsAt={page.offerEndsAt} />}
                    <button type="button" onClick={scrollToOrder} className="mt-6 rounded-xl bg-[var(--color-primary)] px-8 py-3.5 text-lg font-bold text-white shadow-lg transition hover:opacity-90">{cta}</button>
                </div>
            </section>

            <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
                {video && (
                    <section className="overflow-hidden rounded-2xl bg-black shadow-sm">
                        <div className="relative w-full pt-[56.25%]">
                            <iframe src={video} title="Product video" className="absolute inset-0 h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
                        </div>
                    </section>
                )}

                {page.benefits?.length > 0 && (
                    <section className="rounded-2xl bg-white p-5 shadow-sm">
                        <h2 className="mb-3 text-xl font-bold">কেন কিনবেন?</h2>
                        <ul className="space-y-2.5">
                            {page.benefits.map((b: string, i: number) => (
                                <li key={i} className="flex items-start gap-2.5 text-base"><FiCheckCircle className="mt-1 shrink-0 text-[var(--color-primary)]" /> {b}</li>
                            ))}
                        </ul>
                    </section>
                )}

                {images.length > 0 && (
                    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {images.map((src, i) => <img key={i} src={src} alt="" className="aspect-square w-full rounded-xl bg-white object-cover shadow-sm" loading="lazy" />)}
                    </section>
                )}

                {page.description && (
                    <section className="rounded-2xl bg-white p-5 shadow-sm">
                        <h2 className="mb-2 text-xl font-bold">বিস্তারিত</h2>
                        <p className="whitespace-pre-line leading-relaxed text-gray-700">{page.description}</p>
                    </section>
                )}

                {page.reviews?.length > 0 && (
                    <section className="rounded-2xl bg-white p-5 shadow-sm">
                        <h2 className="mb-3 text-xl font-bold">কাস্টমারদের মতামত</h2>
                        <div className="space-y-3">
                            {page.reviews.map((r: any, i: number) => (
                                <div key={i} className="rounded-xl bg-gray-50 p-3.5">
                                    <div className="flex items-center gap-1 text-amber-400">{Array.from({ length: r.rating || 5 }).map((_, j) => <FiStar key={j} fill="currentColor" size={14} />)}</div>
                                    {r.text && <p className="mt-1.5 text-gray-700">{r.text}</p>}
                                    {r.name && <p className="mt-1 text-sm font-semibold text-gray-500">— {r.name}</p>}
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {page.faqs?.length > 0 && (
                    <section className="rounded-2xl bg-white p-5 shadow-sm">
                        <h2 className="mb-3 text-xl font-bold">সাধারণ প্রশ্ন</h2>
                        <div className="divide-y divide-gray-100">
                            {page.faqs.map((f: any, i: number) => (
                                <details key={i} className="group py-3">
                                    <summary className="cursor-pointer list-none font-semibold text-gray-800">{f.question}</summary>
                                    {f.answer && <p className="mt-2 whitespace-pre-line text-gray-600">{f.answer}</p>}
                                </details>
                            ))}
                        </div>
                    </section>
                )}

                {/* Order form */}
                <section id="order" className="scroll-mt-4 rounded-2xl border-2 border-[var(--color-primary)] bg-white p-5 shadow-sm">
                    {done ? (
                        <div className="py-6 text-center">
                            <FiCheckCircle size={48} className="mx-auto text-emerald-500" />
                            <h2 className="mt-3 text-2xl font-bold">ধন্যবাদ! অর্ডার হয়েছে</h2>
                            <p className="mt-2 text-gray-600">অর্ডার নম্বর <b>{done.orderId}</b> · মোট {taka(done.total)} (ক্যাশ অন ডেলিভারি)</p>
                            <p className="mt-1 text-gray-600">অর্ডার নিশ্চিত করতে আমরা শীঘ্রই আপনাকে কল করব।</p>
                        </div>
                    ) : (
                        <form onSubmit={submit} onFocus={onFormFocus} noValidate>
                            <h2 className="mb-4 text-center text-xl font-bold">{page.orderHeading || 'অর্ডার করতে নিচের ফর্মটি পূরণ করুন'}</h2>

                            {variants.length > 0 && (
                                <div className="mb-4">
                                    <p className="mb-2 text-sm font-semibold text-gray-700">পছন্দ করুন</p>
                                    <div className="flex flex-wrap gap-2">
                                        {variants.map((v, i) => (
                                            <button key={i} type="button" onClick={() => setVariantIdx(i)} disabled={!(Number(v.stock) > 0)}
                                                className={`rounded-lg border px-3 py-1.5 text-sm ${i === variantIdx ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white' : 'border-gray-300 bg-white text-gray-700'} disabled:opacity-40`}>
                                                {[v.color, v.size].filter(Boolean).join(' / ')}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="space-y-3">
                                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="আপনার নাম *" autoComplete="name"
                                    className="h-12 w-full rounded-xl border border-gray-300 px-4 text-base outline-none focus:border-[var(--color-primary)]" />
                                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="মোবাইল নম্বর *" inputMode="tel" autoComplete="tel"
                                    className="h-12 w-full rounded-xl border border-gray-300 px-4 text-base outline-none focus:border-[var(--color-primary)]" />
                                <textarea value={address} onChange={(e) => setAddress(e.target.value)} placeholder="সম্পূর্ণ ঠিকানা (বাসা, এলাকা, থানা, জেলা) *" rows={3} autoComplete="street-address"
                                    className="w-full rounded-xl border border-gray-300 px-4 py-3 text-base outline-none focus:border-[var(--color-primary)]" />
                            </div>

                            <div className="mt-4 flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3">
                                <span className="font-semibold text-gray-700">পরিমাণ</span>
                                <div className="flex items-center gap-3">
                                    <button type="button" aria-label="কমান" onClick={() => setQty((q) => Math.max(1, q - 1))} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-300 bg-white"><FiMinus /></button>
                                    <span className="w-6 text-center text-lg font-bold">{qty}</span>
                                    <button type="button" aria-label="বাড়ান" onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-300 bg-white"><FiPlus /></button>
                                </div>
                            </div>

                            <div className="mt-3 space-y-1.5 rounded-xl bg-gray-50 px-4 py-3 text-sm">
                                <div className="flex justify-between"><span className="text-gray-600">{product.name} × {qty}</span><span>{taka(subtotal)}</span></div>
                                <div className="flex justify-between"><span className="text-gray-600">ডেলিভারি চার্জ</span><span>{shipping === null ? '—' : shipping === 0 ? 'ফ্রি' : taka(shipping)}</span></div>
                                <div className="flex justify-between border-t border-gray-200 pt-1.5 text-base font-bold"><span>মোট</span><span className="text-[var(--color-primary)]">{taka(total)}</span></div>
                                <p className="text-xs text-gray-500">পণ্য হাতে পেয়ে টাকা দিন (ক্যাশ অন ডেলিভারি)</p>
                            </div>

                            {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}

                            <button type="submit" disabled={submitting || stock <= 0}
                                className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] text-lg font-bold text-white shadow-lg transition hover:opacity-90 disabled:opacity-50">
                                {stock <= 0 ? 'স্টক শেষ' : submitting ? 'অর্ডার হচ্ছে…' : <><FiPhoneCall /> অর্ডার কনফার্ম করুন — {taka(total)}</>}
                            </button>
                        </form>
                    )}
                </section>
            </div>

            {/* Phones: the order button stays in reach while scrolling */}
            {!done && (
                <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white p-3 sm:hidden">
                    <button type="button" onClick={scrollToOrder} className="h-12 w-full rounded-xl bg-[var(--color-primary)] text-base font-bold text-white">{cta} — {taka(price)}</button>
                </div>
            )}
        </div>
    );
}
