/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useEffect, useState } from 'react';
import LandingView, { type LandingBrand } from '@/components/landing/LandingView';

type Draft = { page: any; sitePhone: string; selectedId: string };

/**
 * Draws the page the editor (this window's parent, same site only) posts in, and tells
 * it which section was clicked. Messages: in "lp:page" / "lp:scroll", out "lp:ready" /
 * "lp:select".
 */
export default function PreviewFrame({ brand }: { brand: LandingBrand }) {
    const [draft, setDraft] = useState<Draft | null>(null);

    useEffect(() => {
        const onMessage = (e: MessageEvent) => {
            if (e.origin !== window.location.origin || e.source !== window.parent) return;
            const m = e.data || {};
            if (m.type === 'lp:page') setDraft({ page: m.page, sitePhone: String(m.sitePhone || ''), selectedId: String(m.selectedId || '') });
            if (m.type === 'lp:scroll' && m.id) document.getElementById(`lp-${m.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
        window.addEventListener('message', onMessage);
        window.parent?.postMessage({ type: 'lp:ready' }, window.location.origin);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    if (!draft) return <div className="flex min-h-screen items-center justify-center text-sm text-gray-400">Loading preview…</div>;
    return (
        <LandingView
            page={draft.page}
            preview
            brand={brand}
            sitePhone={draft.sitePhone}
            selectedId={draft.selectedId}
            onSelect={(id) => window.parent?.postMessage({ type: 'lp:select', id }, window.location.origin)}
        />
    );
}
