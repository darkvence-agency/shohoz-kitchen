/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useMemo, useState } from 'react';
import LandingView, { type LandingBrand, type PreviewBuilder } from '@/components/landing/LandingView';

type Draft = { page: any; sitePhone: string; selectedId: string; selectedEl: string };

const post = (m: Record<string, unknown>) => window.parent?.postMessage(m, window.location.origin);

/**
 * Draws the page the editor (this window's parent, same site only) posts in, and tells
 * it what was clicked or dropped.
 * In: "lp:page", "lp:scroll". Out: "lp:ready", "lp:select" (section, element), "lp:drop"
 * (an element dropped into a column or the new-row area), "lp:key" (Delete, undo and save
 * pressed while the preview has the keyboard).
 */
export default function PreviewFrame({ brand }: { brand: LandingBrand }) {
    const [draft, setDraft] = useState<Draft | null>(null);
    useEffect(() => {
        const onMessage = (e: MessageEvent) => {
            if (e.origin !== window.location.origin || e.source !== window.parent) return;
            const m = e.data || {};
            if (m.type === 'lp:page') setDraft({ page: m.page, sitePhone: String(m.sitePhone || ''), selectedId: String(m.selectedId || ''), selectedEl: String(m.selectedEl || '') });
            if (m.type === 'lp:scroll') {
                const el = m.el ? document.querySelector(`[data-el="${String(m.el).replace(/[^\w-]/g, '')}"]`) : m.id ? document.getElementById(`lp-${m.id}`) : null;
                el?.scrollIntoView({ behavior: 'smooth', block: m.el ? 'center' : 'start' });
            }
        };
        const onKey = (e: KeyboardEvent) => {
            const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName || '');
            const mod = e.ctrlKey || e.metaKey;
            let key = '';
            if (mod && e.key.toLowerCase() === 's') key = 'save';
            else if (!typing && mod && e.key.toLowerCase() === 'z') key = 'undo';
            else if (!typing && (e.key === 'Delete' || e.key === 'Backspace')) key = 'delete';
            if (!key) return;
            e.preventDefault();
            window.parent?.postMessage({ type: 'lp:key', key }, window.location.origin);
        };
        window.addEventListener('message', onMessage);
        window.addEventListener('keydown', onKey);
        window.parent?.postMessage({ type: 'lp:ready' }, window.location.origin);
        return () => { window.removeEventListener('message', onMessage); window.removeEventListener('keydown', onKey); };
    }, []);

    const selectedEl = draft?.selectedEl || '';
    const builder: PreviewBuilder = useMemo(() => ({
        selectedEl,
        onSelectElement: (id, el) => post({ type: 'lp:select', id, el }),
        onDrop: (target, payload) => post({ type: 'lp:drop', target, payload }),
    }), [selectedEl]);

    if (!draft) return <div className="flex min-h-screen items-center justify-center text-sm text-gray-400">Loading preview…</div>;
    return (
        <LandingView
            page={draft.page}
            preview
            brand={brand}
            sitePhone={draft.sitePhone}
            selectedId={draft.selectedId}
            onSelect={(id) => post({ type: 'lp:select', id })}
            builder={draft.page?.mode === 'free' ? builder : undefined}
        />
    );
}
