/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

/**
 * The free builder's left panel pieces: the element palette (drag onto the preview, or
 * click to add) and one element's settings. Changes go straight up so the preview follows.
 */
import React from 'react';
import type { IconType } from 'react-icons';
import {
    LuHeading, LuPilcrow, LuImage, LuMousePointerClick, LuCirclePlay, LuListChecks, LuBadgeCheck, LuTag, LuBanknote,
    LuTimer, LuMoveVertical, LuMinus, LuMessageSquareQuote,
} from 'react-icons/lu';
import { SingleImageUploader } from '@/components/ui/ImageUploader';
import { Field, INPUT, TEXTAREA, Toggle } from '@/components/admin/ui';
import { ColorInput, Rows, Segment, TRUST_ICONS, toLocalInput } from './SectionFields';
import { DND_NEW } from '@/components/landing/LandingView';
import { ELEMENTS, type ElementType, type LandingElement } from '@/components/landing/builder';

type Data = Record<string, any>;

export const ELEMENT_ICON: Record<ElementType, IconType> = {
    heading: LuHeading, text: LuPilcrow, image: LuImage, button: LuMousePointerClick, video: LuCirclePlay, list: LuListChecks,
    iconBox: LuBadgeCheck, badge: LuTag, price: LuBanknote, countdown: LuTimer, spacer: LuMoveVertical, divider: LuMinus,
    review: LuMessageSquareQuote,
};

/** Every element as a tile: drag it onto the preview, or click to add it where the selection is. */
export function ElementPalette({ onAdd }: { onAdd: (type: ElementType) => void }) {
    return (
        <div className="grid grid-cols-3 gap-2">
            {ELEMENTS.map((m) => {
                const Icon = ELEMENT_ICON[m.type];
                return (
                    <button key={m.type} type="button" draggable title={m.hint}
                        onDragStart={(e) => { e.dataTransfer.setData(DND_NEW, m.type); e.dataTransfer.effectAllowed = 'copy'; }}
                        onClick={() => onAdd(m.type)}
                        className="group flex cursor-grab flex-col items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-1 py-3 text-center transition hover:-translate-y-0.5 hover:border-[var(--color-primary)] hover:shadow-md active:cursor-grabbing">
                        <Icon size={20} className="text-gray-500 group-hover:text-[var(--color-primary)]" />
                        <span className="text-xs font-medium text-gray-800">{m.label}</span>
                    </button>
                );
            })}
        </div>
    );
}

const ALIGN3 = [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }];

export default function ElementFields({ el, onChange }: { el: LandingElement; onChange: (el: LandingElement) => void }) {
    const d: Data = el.data || {};
    const set = (patch: Data) => onChange({ ...el, data: { ...d, ...patch } });
    const align = (options = ALIGN3, fallback = 'left') => <Field label="Alignment"><Segment value={d.align || fallback} onChange={(v) => set({ align: v })} options={options} /></Field>;
    const colour = (label = 'Colour', hint = 'Empty = the page colour') => <Field label={label} hint={hint}><ColorInput value={d.color || ''} placeholder="Page colour" onChange={(c) => set({ color: c })} /></Field>;

    let fields: React.ReactNode = null;
    switch (el.type) {
        case 'heading':
            fields = <>
                <Field label="Text"><textarea className={TEXTAREA} rows={2} value={d.text || ''} maxLength={200} onChange={(e) => set({ text: e.target.value })} autoFocus /></Field>
                <Field label="Size"><Segment value={d.size || 'lg'} onChange={(size) => set({ size })} options={[{ value: 'sm', label: 'S' }, { value: 'md', label: 'M' }, { value: 'lg', label: 'L' }, { value: 'xl', label: 'XL' }]} /></Field>
                <Field label="Level" hint="H1 for the page's main title (one per page), H2 for section titles."><Segment value={d.tag || 'h2'} onChange={(tag) => set({ tag })} options={[{ value: 'h1', label: 'H1' }, { value: 'h2', label: 'H2' }, { value: 'h3', label: 'H3' }]} /></Field>
                {align()}
                {colour()}
            </>;
            break;
        case 'text':
            fields = <>
                <Field label="Text"><textarea className={TEXTAREA} rows={6} value={d.text || ''} maxLength={3000} onChange={(e) => set({ text: e.target.value })} autoFocus /></Field>
                <Field label="Size"><Segment value={d.size || 'md'} onChange={(size) => set({ size })} options={[{ value: 'sm', label: 'S' }, { value: 'md', label: 'M' }, { value: 'lg', label: 'L' }]} /></Field>
                {align()}
                {colour()}
            </>;
            break;
        case 'image':
            fields = <>
                <SingleImageUploader label="Image" value={d.src || ''} onChange={(src) => set({ src })} />
                <Field label="Describe the image" hint="For search engines and screen readers."><input className={INPUT} value={d.alt || ''} maxLength={120} onChange={(e) => set({ alt: e.target.value })} /></Field>
                <Field label="Size"><Segment value={d.width || 'full'} onChange={(width) => set({ width })} options={[{ value: 'sm', label: 'S' }, { value: 'md', label: 'M' }, { value: 'lg', label: 'L' }, { value: 'full', label: 'Full' }]} /></Field>
                {align(ALIGN3, 'center')}
                <Toggle label="Rounded corners" checked={d.rounded !== false} onChange={(rounded) => set({ rounded })} />
                <Toggle label="Shadow" checked={!!d.shadow} onChange={(shadow) => set({ shadow })} />
                <Toggle label="Clicking it goes to the order form" checked={!!d.toOrder} onChange={(toOrder) => set({ toOrder })} />
            </>;
            break;
        case 'button':
            fields = <>
                <Field label="Text"><input className={INPUT} value={d.text || ''} maxLength={60} onChange={(e) => set({ text: e.target.value })} autoFocus /></Field>
                <Field label="When clicked"><Segment value={d.action || 'order'} onChange={(action) => set({ action })} options={[{ value: 'order', label: 'Order form' }, { value: 'call', label: 'Call' }, { value: 'link', label: 'Link' }]} /></Field>
                {d.action === 'call' && (
                    <Field label="Phone number" hint="Empty = the shop number from Site content → Contact"><input className={INPUT} value={d.phone || ''} maxLength={20} inputMode="tel" placeholder="01XXXXXXXXX" onChange={(e) => set({ phone: e.target.value })} /></Field>
                )}
                {d.action === 'link' && (
                    <Field label="Link" hint="Starts with https://. Opens in a new tab."><input className={INPUT} value={d.url || ''} maxLength={500} placeholder="https://…" onChange={(e) => set({ url: e.target.value.trim() })} /></Field>
                )}
                <Field label="Position"><Segment value={d.align || 'left'} onChange={(v) => set({ align: v })} options={[...ALIGN3, { value: 'full', label: 'Full' }]} /></Field>
                <Field label="Style"><Segment value={d.style || 'solid'} onChange={(style) => set({ style })} options={[{ value: 'solid', label: 'Filled' }, { value: 'outline', label: 'Outline' }]} /></Field>
                <Field label="Size"><Segment value={d.size || 'lg'} onChange={(size) => set({ size })} options={[{ value: 'md', label: 'M' }, { value: 'lg', label: 'L' }]} /></Field>
                {colour('Colour', 'Empty = the button colour from Design')}
            </>;
            break;
        case 'video':
            fields = <Field label="Video link" hint="YouTube or Facebook"><input className={INPUT} value={d.url || ''} maxLength={500} onChange={(e) => set({ url: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" autoFocus /></Field>;
            break;
        case 'list':
            fields = <>
                <Field label="Points">
                    <Rows items={(d.items || []) as string[]} onChange={(items) => set({ items })} make={() => ''} max={20} addLabel="Add a point"
                        render={(item, put) => <input className={INPUT} value={item} maxLength={200} onChange={(e) => put(e.target.value)} />} />
                </Field>
                <Field label="Mark"><Segment value={d.icon || 'check'} onChange={(icon) => set({ icon })} options={[{ value: 'check', label: '✓' }, { value: 'star', label: '★' }, { value: 'arrow', label: '→' }, { value: 'dot', label: '•' }]} /></Field>
                <Field label="Size"><Segment value={d.size || 'md'} onChange={(size) => set({ size })} options={[{ value: 'md', label: 'M' }, { value: 'lg', label: 'L' }]} /></Field>
            </>;
            break;
        case 'iconBox':
            fields = <>
                <Field label="Icon">
                    <select className={INPUT} value={d.icon || 'shield'} onChange={(e) => set({ icon: e.target.value })}>
                        {TRUST_ICONS.map((ic) => <option key={ic.id} value={ic.id}>{ic.label}</option>)}
                    </select>
                </Field>
                <Field label="Title"><input className={INPUT} value={d.title || ''} maxLength={80} onChange={(e) => set({ title: e.target.value })} /></Field>
                <Field label="Text"><textarea className={TEXTAREA} rows={2} value={d.text || ''} maxLength={300} onChange={(e) => set({ text: e.target.value })} /></Field>
                {align([{ value: 'left', label: 'Beside' }, { value: 'center', label: 'Above' }], 'center')}
            </>;
            break;
        case 'badge':
            fields = <>
                <Field label="Text"><input className={INPUT} value={d.text || ''} maxLength={60} onChange={(e) => set({ text: e.target.value })} autoFocus /></Field>
                {align()}
                {colour('Colour', 'Empty = a light tint of the page colour')}
            </>;
            break;
        case 'price':
            fields = <>
                <p className="rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">The price comes from the product, so it is always the one the order form charges.</p>
                <Field label="Size"><Segment value={d.size || 'lg'} onChange={(size) => set({ size })} options={[{ value: 'md', label: 'M' }, { value: 'lg', label: 'L' }]} /></Field>
                {align()}
                <Toggle label="Show the discount and saving" checked={d.showSaving !== false} onChange={(showSaving) => set({ showSaving })} />
            </>;
            break;
        case 'countdown':
            fields = <>
                <Field label="Heading"><input className={INPUT} value={d.heading || ''} maxLength={160} onChange={(e) => set({ heading: e.target.value })} /></Field>
                <Field label="Offer ends" hint="The countdown hides itself once this time has passed.">
                    <input type="datetime-local" className={INPUT} value={toLocalInput(d.endsAt)} onChange={(e) => set({ endsAt: e.target.value ? new Date(e.target.value).toISOString() : '' })} />
                </Field>
                {align(ALIGN3, 'center')}
            </>;
            break;
        case 'spacer':
            fields = (
                <Field label={`Height: ${Number(d.height) || 40}px`}>
                    <input type="range" min={8} max={200} step={4} value={Number(d.height) || 40} onChange={(e) => set({ height: Number(e.target.value) })} className="w-full accent-[var(--color-primary)]" />
                </Field>
            );
            break;
        case 'divider':
            fields = <>
                <Field label="Style"><Segment value={d.style || 'solid'} onChange={(style) => set({ style })} options={[{ value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' }]} /></Field>
                <Field label="Length"><Segment value={d.width || 'full'} onChange={(width) => set({ width })} options={[{ value: 'full', label: 'Full' }, { value: 'short', label: 'Short' }]} /></Field>
                {colour('Colour', 'Empty = light grey')}
            </>;
            break;
        case 'review':
            fields = <>
                <div className="grid grid-cols-[1fr_96px] gap-2">
                    <Field label="Name"><input className={INPUT} value={d.name || ''} maxLength={80} onChange={(e) => set({ name: e.target.value })} /></Field>
                    <Field label="Stars">
                        <select className={INPUT} value={d.rating || 5} onChange={(e) => set({ rating: Number(e.target.value) })}>
                            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}
                        </select>
                    </Field>
                </div>
                <Field label="What they said"><textarea className={TEXTAREA} rows={3} value={d.text || ''} maxLength={600} onChange={(e) => set({ text: e.target.value })} /></Field>
                <SingleImageUploader label="Photo or screenshot (optional)" value={d.image || ''} onChange={(image) => set({ image })} />
            </>;
            break;
    }

    return (
        <div className="space-y-4">
            {fields}
            <Field label="Show on" hint="Try it with the phone / desktop buttons above the preview.">
                <Segment value={el.hideOn || ''} onChange={(hideOn) => onChange({ ...el, hideOn: hideOn as LandingElement['hideOn'] })}
                    options={[{ value: '', label: 'All screens' }, { value: 'desktop', label: 'Phones only' }, { value: 'mobile', label: 'Computers only' }]} />
            </Field>
        </div>
    );
}
