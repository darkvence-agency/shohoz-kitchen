/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

/**
 * The fields of one landing page section in the builder's left panel. Every change goes
 * straight up (onChange) so the live preview follows as staff type.
 */
import React, { useEffect, useRef } from 'react';
import { LuPlus, LuTrash2, LuArrowUp, LuArrowDown } from 'react-icons/lu';
import { SingleImageUploader, MultipleImageUploader } from '@/components/ui/ImageUploader';
import { Field, INPUT, TEXTAREA, Toggle, cx } from '@/components/admin/ui';
import { ROW_LAYOUTS, relayout, type LandingSection, type RowLayout, type TrustIcon } from '@/components/landing/builder';

type Data = Record<string, any>;

/* ─── Small building blocks ─────────────────────────────── */

export function ColorInput({ value, onChange, placeholder = 'Template colour' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
    const valid = /^#[0-9a-f]{6}$/i.test(value);
    return (
        <div className="flex items-center gap-2">
            <label className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-gray-200"
                style={{ background: valid ? value : 'repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 50% / 12px 12px' }}>
                <input type="color" value={valid ? value : '#ffffff'} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Pick a colour" />
            </label>
            <input className={INPUT} value={value} maxLength={7} placeholder={placeholder}
                onChange={(e) => onChange(e.target.value.trim())} />
            {value && <button type="button" onClick={() => onChange('')} className="shrink-0 text-xs font-medium text-gray-500 hover:text-gray-800">Reset</button>}
        </div>
    );
}

export function Segment<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
    return (
        <div className="inline-flex rounded-xl bg-gray-100 p-1">
            {options.map((o) => (
                <button key={String(o.value)} type="button" onClick={() => onChange(o.value)}
                    className={cx('rounded-lg px-3 py-1.5 text-sm font-medium transition', value === o.value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

/** A list of rows (benefits, reviews, questions…) with add, remove and move. */
export function Rows<T>({ items, onChange, make, max, addLabel, render }: {
    items: T[]; onChange: (items: T[]) => void; make: () => T; max: number; addLabel: string;
    render: (item: T, set: (patch: Partial<T> | T) => void, i: number) => React.ReactNode;
}) {
    // A row just added gets the cursor, so staff can type straight away.
    const box = useRef<HTMLDivElement>(null);
    const added = useRef(false);
    useEffect(() => {
        if (!added.current) return;
        added.current = false;
        box.current?.querySelector<HTMLElement>(':scope > div:last-of-type input, :scope > div:last-of-type textarea')?.focus();
    }, [items.length]);
    const move = (i: number, by: number) => {
        const next = [...items];
        const [x] = next.splice(i, 1);
        next.splice(i + by, 0, x);
        onChange(next);
    };
    return (
        <div ref={box} className="space-y-2.5">
            {items.map((item, i) => (
                <div key={i} className="group relative rounded-xl border border-gray-200 bg-gray-50/60 p-3 pr-10">
                    {render(item, (patch) => onChange(items.map((x, j) => (j === i ? (typeof patch === 'object' && patch !== null && typeof x === 'object' ? { ...x, ...patch } : patch as T) : x))), i)}
                    <div className="absolute right-1.5 top-1.5 flex flex-col">
                        <button type="button" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))} className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"><LuTrash2 size={14} /></button>
                        {i > 0 && <button type="button" aria-label="Move up" onClick={() => move(i, -1)} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><LuArrowUp size={14} /></button>}
                        {i < items.length - 1 && <button type="button" aria-label="Move down" onClick={() => move(i, 1)} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><LuArrowDown size={14} /></button>}
                    </div>
                </div>
            ))}
            {items.length < max && (
                <button type="button" onClick={() => { added.current = true; onChange([...items, make()]); }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-gray-300 py-2.5 text-sm font-medium text-gray-600 hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]">
                    <LuPlus size={15} /> {addLabel}
                </button>
            )}
        </div>
    );
}

export const TRUST_ICONS: { id: TrustIcon; label: string }[] = [
    { id: 'cash', label: 'Cash' }, { id: 'truck', label: 'Delivery' }, { id: 'shield', label: 'Shield' }, { id: 'refresh', label: 'Return' },
    { id: 'phone', label: 'Phone' }, { id: 'star', label: 'Star' }, { id: 'gift', label: 'Gift' }, { id: 'clock', label: 'Clock' },
];

// <input type="datetime-local"> works in local time without a zone; the page stores ISO.
export const toLocalInput = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/* ─── Per section type ──────────────────────────────────── */

export default function SectionFields({ section, onChange, productName }: {
    section: LandingSection;
    onChange: (s: LandingSection) => void;
    productName: string;
}) {
    const d: Data = section.data || {};
    const set = (patch: Data) => onChange({ ...section, data: { ...d, ...patch } });
    const heading = (placeholder = 'Leave empty for no heading') => (
        <Field label="Heading"><input className={INPUT} value={d.heading || ''} maxLength={160} placeholder={placeholder} onChange={(e) => set({ heading: e.target.value })} /></Field>
    );

    let fields: React.ReactNode = null;
    switch (section.type) {
        case 'hero':
            fields = <>
                <Field label="Offer line" hint="A small tag above the headline, e.g. আজকের অফার: ফ্রি ডেলিভারি">
                    <input className={INPUT} value={d.offerText || ''} maxLength={160} onChange={(e) => set({ offerText: e.target.value })} />
                </Field>
                <Field label="Headline" hint={`Empty = the product name (${productName || '…'})`}>
                    <input className={INPUT} value={d.headline || ''} maxLength={160} onChange={(e) => set({ headline: e.target.value })} placeholder="e.g. এক টানে ডাল কাটুন!" />
                </Field>
                <Field label="Sub-headline"><textarea className={TEXTAREA} rows={2} value={d.subheadline || ''} maxLength={400} onChange={(e) => set({ subheadline: e.target.value })} /></Field>
                <SingleImageUploader label="Banner image" value={d.image || ''} onChange={(url) => set({ image: url })} hint="Empty = the product photo" />
                <Field label="Button text" hint="Empty = এখনই অর্ডার করুন"><input className={INPUT} value={d.buttonText || ''} maxLength={40} onChange={(e) => set({ buttonText: e.target.value })} /></Field>
                <Toggle label="Show the price" checked={d.showPrice !== false} onChange={(v) => set({ showPrice: v })} />
                <Toggle label="Show the promises (cash on delivery, home delivery…)" checked={d.showBadges !== false} onChange={(v) => set({ showBadges: v })} />
            </>;
            break;
        case 'countdown':
            fields = <>
                {heading('e.g. অফার শেষ হতে বাকি')}
                <Field label="Offer ends" hint="The countdown hides itself once this time has passed.">
                    <input type="datetime-local" className={INPUT} value={toLocalInput(d.endsAt)} onChange={(e) => set({ endsAt: e.target.value ? new Date(e.target.value).toISOString() : '' })} />
                </Field>
            </>;
            break;
        case 'video':
            fields = <>
                {heading()}
                <Field label="Video link" hint="YouTube or Facebook">
                    <input className={INPUT} value={d.url || ''} maxLength={500} onChange={(e) => set({ url: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" />
                </Field>
            </>;
            break;
        case 'benefits':
            fields = <>
                {heading()}
                <Field label="Style"><Segment value={d.style || 'list'} onChange={(v) => set({ style: v })} options={[{ value: 'list', label: 'List' }, { value: 'cards', label: 'Cards' }]} /></Field>
                <Field label="Points">
                    <Rows items={(d.items || []) as string[]} onChange={(items) => set({ items })} make={() => ''} max={20} addLabel="Add a point"
                        render={(item, put) => <input className={INPUT} value={item} maxLength={200} onChange={(e) => put(e.target.value)} placeholder="e.g. মরিচা ধরে না" />} />
                </Field>
            </>;
            break;
        case 'gallery':
            fields = <>
                {heading()}
                <Field label="Columns"><Segment value={d.columns === 2 ? 2 : 3} onChange={(v) => set({ columns: v })} options={[{ value: 2, label: '2' }, { value: 3, label: '3' }]} /></Field>
                <MultipleImageUploader label="Photos" values={d.images || []} max={12} onChange={(images) => set({ images })} />
            </>;
            break;
        case 'text':
            fields = <>
                {heading()}
                <Field label="Text"><textarea className={TEXTAREA} rows={7} value={d.body || ''} maxLength={5000} onChange={(e) => set({ body: e.target.value })} placeholder="Size, material, how to use…" /></Field>
                <Field label="Alignment"><Segment value={d.align || 'left'} onChange={(v) => set({ align: v })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }]} /></Field>
            </>;
            break;
        case 'imageText':
            fields = <>
                {heading()}
                <Field label="Text"><textarea className={TEXTAREA} rows={5} value={d.body || ''} maxLength={3000} onChange={(e) => set({ body: e.target.value })} /></Field>
                <SingleImageUploader label="Image" value={d.image || ''} onChange={(url) => set({ image: url })} />
                <Field label="Image side"><Segment value={d.imageSide || 'left'} onChange={(v) => set({ imageSide: v })} options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} /></Field>
                <Field label="Button text" hint="Empty = no button. The button jumps to the order form.">
                    <input className={INPUT} value={d.buttonText || ''} maxLength={40} onChange={(e) => set({ buttonText: e.target.value })} />
                </Field>
            </>;
            break;
        case 'reviews':
            fields = <>
                {heading()}
                <Rows items={(d.items || []) as any[]} onChange={(items) => set({ items })} make={() => ({ name: '', text: '', rating: 5, image: '' })} max={20} addLabel="Add a review"
                    render={(r, put) => (
                        <div className="space-y-2">
                            <div className="grid grid-cols-[1fr_96px] gap-2">
                                <input className={INPUT} value={r.name} maxLength={80} onChange={(e) => put({ name: e.target.value })} placeholder="Name" />
                                <select className={INPUT} value={r.rating} onChange={(e) => put({ rating: Number(e.target.value) })} aria-label="Stars">
                                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}
                                </select>
                            </div>
                            <textarea className={TEXTAREA} rows={2} value={r.text} maxLength={600} onChange={(e) => put({ text: e.target.value })} placeholder="What they said" />
                            <SingleImageUploader label="Photo or screenshot (optional)" value={r.image || ''} onChange={(url) => put({ image: url })} />
                        </div>
                    )} />
            </>;
            break;
        case 'faq':
            fields = <>
                {heading()}
                <Rows items={(d.items || []) as any[]} onChange={(items) => set({ items })} make={() => ({ question: '', answer: '' })} max={20} addLabel="Add a question"
                    render={(f, put) => (
                        <div className="space-y-2">
                            <input className={INPUT} value={f.question} maxLength={200} onChange={(e) => put({ question: e.target.value })} placeholder="Question" />
                            <textarea className={TEXTAREA} rows={2} value={f.answer} maxLength={1000} onChange={(e) => put({ answer: e.target.value })} placeholder="Answer" />
                        </div>
                    )} />
            </>;
            break;
        case 'trust':
            fields = <>
                {heading()}
                <Rows items={(d.items || []) as any[]} onChange={(items) => set({ items })} make={() => ({ icon: 'shield', title: '', text: '' })} max={8} addLabel="Add a badge"
                    render={(t, put) => (
                        <div className="space-y-2">
                            <div className="grid grid-cols-[110px_1fr] gap-2">
                                <select className={INPUT} value={t.icon} onChange={(e) => put({ icon: e.target.value })} aria-label="Icon">
                                    {TRUST_ICONS.map((ic) => <option key={ic.id} value={ic.id}>{ic.label}</option>)}
                                </select>
                                <input className={INPUT} value={t.title} maxLength={60} onChange={(e) => put({ title: e.target.value })} placeholder="Title" />
                            </div>
                            <input className={INPUT} value={t.text} maxLength={160} onChange={(e) => put({ text: e.target.value })} placeholder="Short line" />
                        </div>
                    )} />
            </>;
            break;
        case 'call':
            fields = <>
                {heading()}
                <Field label="Text"><textarea className={TEXTAREA} rows={2} value={d.text || ''} maxLength={300} onChange={(e) => set({ text: e.target.value })} /></Field>
                <Field label="Phone number" hint="Empty = the shop number from Site content → Contact">
                    <input className={INPUT} value={d.phone || ''} maxLength={20} inputMode="tel" onChange={(e) => set({ phone: e.target.value })} placeholder="01XXXXXXXXX" />
                </Field>
                <Field label="Button text" hint="Empty = কল করুন"><input className={INPUT} value={d.buttonText || ''} maxLength={40} onChange={(e) => set({ buttonText: e.target.value })} /></Field>
            </>;
            break;
        case 'row':
            fields = <RowFields data={d} onChange={(data) => onChange({ ...section, data })} />;
            break;
        case 'orderForm':
            fields = <>
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">The checkout of this page: the product, size/colour, quantity, name, phone, address, delivery charge and total. Every page has one and it can&apos;t be hidden, but you can move it anywhere.</p>
                {heading('Empty = অর্ডার করতে নিচের ফর্মটি পূরণ করুন')}
                <Field label="Button text" hint="Empty = অর্ডার কনফার্ম করুন"><input className={INPUT} value={d.buttonText || ''} maxLength={40} onChange={(e) => set({ buttonText: e.target.value })} /></Field>
                <Field label="Note under the total" hint="Empty = পণ্য হাতে পেয়ে টাকা দিন (ক্যাশ অন ডেলিভারি)">
                    <input className={INPUT} value={d.note || ''} maxLength={200} onChange={(e) => set({ note: e.target.value })} />
                </Field>
            </>;
            break;
    }

    return (
        <div className="space-y-4">
            {fields}
            <Field label="Background" hint={section.type === 'row' ? 'Empty = the page background' : "Empty = the template's background"}>
                <ColorInput value={section.bg || ''} onChange={(bg) => onChange({ ...section, bg })} />
            </Field>
        </div>
    );
}

/* ─── Row (free builder) ────────────────────────────────── */

/** A small drawing of a row layout: one bar per column, widths in proportion. */
export function LayoutIcon({ parts, active }: { parts: number[]; active?: boolean }) {
    return (
        <span className="flex h-7 w-12 gap-[3px]">
            {parts.map((p, i) => <span key={i} className={cx('rounded-[3px]', active ? 'bg-[var(--color-primary)]' : 'bg-gray-300')} style={{ flex: p }} />)}
        </span>
    );
}

/** A row's layout and look. Its elements are edited by clicking them in the preview. */
export function RowFields({ data, onChange }: { data: Data; onChange: (d: Data) => void }) {
    const set = (patch: Data) => onChange({ ...data, ...patch });
    return (
        <>
            <Field label="Columns" hint="On phones the columns stack one under another.">
                <div className="grid grid-cols-5 gap-1.5">
                    {ROW_LAYOUTS.map((l) => (
                        <button key={l.id} type="button" title={l.label} aria-label={l.label} aria-pressed={data.layout === l.id}
                            onClick={() => onChange(relayout(data, l.id as RowLayout))}
                            className={cx('flex items-center justify-center rounded-xl border py-2.5', data.layout === l.id ? 'border-[var(--color-primary)] bg-[var(--color-primary-lightest)]' : 'border-gray-200 hover:border-gray-300')}>
                            <LayoutIcon parts={l.parts} active={data.layout === l.id} />
                        </button>
                    ))}
                </div>
            </Field>
            <Field label="Width"><Segment value={data.width || 'wide'} onChange={(width) => set({ width })} options={[{ value: 'narrow', label: 'Narrow' }, { value: 'medium', label: 'Medium' }, { value: 'wide', label: 'Wide' }, { value: 'full', label: 'Full' }]} /></Field>
            <Field label="Space above and below"><Segment value={data.padding || 'md'} onChange={(padding) => set({ padding })} options={[{ value: 'none', label: 'None' }, { value: 'sm', label: 'S' }, { value: 'md', label: 'M' }, { value: 'lg', label: 'L' }]} /></Field>
            <Field label="Line up columns"><Segment value={data.valign || 'center'} onChange={(valign) => set({ valign })} options={[{ value: 'top', label: 'Top' }, { value: 'center', label: 'Middle' }]} /></Field>
            <SingleImageUploader label="Background image (optional)" value={data.bgImage || ''} onChange={(bgImage) => set({ bgImage })} />
            {data.bgImage && (
                <Field label={`Darken the image: ${Number(data.overlay) || 0}%`} hint="Darker keeps the text on it readable.">

                    <input type="range" min={0} max={85} step={5} value={Number(data.overlay) || 0} onChange={(e) => set({ overlay: Number(e.target.value) })} className="w-full accent-[var(--color-primary)]" />
                </Field>
            )}
        </>
    );
}
