"use client";

/** The three landing page templates as cards, each with a small drawing of its layout. */
import React from 'react';
import { LuCheck } from 'react-icons/lu';
import { cx } from '@/components/admin/ui';
import { TEMPLATES, type TemplateId } from '@/components/landing/builder';

const bar = (w: string, h = 'h-1.5', c = 'bg-gray-300') => <span className={cx('block rounded-full', w, h, c)} />;

/** A miniature of each template: where the banner, photos and order form sit. */
function Thumb({ id }: { id: TemplateId }) {
    if (id === 'bold') {
        return (
            <div className="h-full overflow-hidden rounded-lg bg-orange-50">
                <div className="space-y-1.5 bg-gradient-to-br from-red-700 to-red-900 px-3 pb-3 pt-2.5 text-center">
                    <span className="mx-auto block h-2 w-12 -rotate-2 rounded-sm bg-yellow-400" />
                    <span className="mx-auto block h-2.5 w-24 rounded-full bg-white/90" />
                    <span className="mx-auto block h-9 w-20 rounded-md bg-white" />
                    <span className="mx-auto block h-3 w-16 rounded-md bg-yellow-400" />
                </div>
                <div className="flex justify-center gap-1 py-2">{[0, 1, 2, 3].map((i) => <span key={i} className="h-4 w-5 rounded bg-gray-800" />)}</div>
                <div className="mx-3 rounded-md border-2 border-red-700 bg-white p-1.5">{bar('w-full')}<span className="mt-1 block h-2 rounded bg-yellow-400" /></div>
            </div>
        );
    }
    if (id === 'story') {
        return (
            <div className="h-full overflow-hidden rounded-lg bg-white">
                <div className="grid grid-cols-2 items-center gap-2 px-3 py-3">
                    <div className="space-y-1.5">{bar('w-8', 'h-1', 'bg-teal-600')}{bar('w-full', 'h-2.5', 'bg-gray-700')}{bar('w-4/5')}<span className="block h-2.5 w-12 rounded bg-teal-700" /></div>
                    <span className="block aspect-square rounded-md bg-teal-100" />
                </div>
                <div className="mx-3 flex aspect-[16/7] items-center justify-center rounded-md bg-gray-800"><span className="h-0 w-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-white" /></div>
                <div className="grid grid-cols-2 gap-2 bg-teal-50 px-3 py-2.5">
                    <span className="block h-8 rounded bg-teal-100" />
                    <div className="space-y-1">{bar('w-full', 'h-1.5', 'bg-gray-600')}{bar('w-4/5')}{bar('w-3/5')}</div>
                </div>
            </div>
        );
    }
    return (
        <div className="h-full overflow-hidden rounded-lg bg-gray-100">
            <div className="space-y-1.5 bg-gradient-to-b from-[var(--color-primary-lightest)] to-gray-100 px-3 pb-2 pt-3 text-center">
                <span className="mx-auto block h-2.5 w-24 rounded-full bg-gray-700" />
                <span className="mx-auto block h-10 w-24 rounded-md bg-white" />
                <span className="mx-auto block h-3 w-16 rounded-md bg-[var(--color-primary)]" />
            </div>
            <div className="mx-3 space-y-1 rounded-md bg-white p-2">{bar('w-1/2', 'h-1.5', 'bg-gray-600')}{bar('w-full')}{bar('w-4/5')}</div>
            <div className="mx-3 mt-1.5 grid grid-cols-3 gap-1">{[0, 1, 2].map((i) => <span key={i} className="aspect-square rounded bg-white" />)}</div>
        </div>
    );
}

/** compact: one per row, a small drawing beside the text (for the builder's side panel). */
export default function TemplatePicker({ value, onChange, compact = false }: { value?: TemplateId; onChange: (id: TemplateId) => void; compact?: boolean }) {
    return (
        <div className={cx('grid gap-3', !compact && 'sm:grid-cols-3')}>
            {TEMPLATES.map((t) => {
                const active = value === t.id;
                return (
                    <button key={t.id} type="button" onClick={() => onChange(t.id)} aria-pressed={active}
                        className={cx('group relative flex rounded-2xl border-2 bg-white p-2.5 text-left transition', compact ? 'items-center gap-3' : 'flex-col',
                            active ? 'border-[var(--color-primary)] shadow-md' : 'border-gray-200 hover:border-gray-300 hover:shadow-sm')}>
                        <div className={compact ? 'h-24 w-28 shrink-0' : 'h-36'}><Thumb id={t.id} /></div>
                        <div className={compact ? 'min-w-0 pr-6' : 'px-1 pb-1 pt-2.5'}>
                            <p className="font-semibold text-gray-900">{t.label}</p>
                            <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{t.tagline}</p>
                        </div>
                        {active && <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow"><LuCheck size={14} /></span>}
                    </button>
                );
            })}
        </div>
    );
}
