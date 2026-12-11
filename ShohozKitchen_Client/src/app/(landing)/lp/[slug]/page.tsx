/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { decodeSlug } from '@/lib/productUrl';
import LandingView from '@/components/landing/LandingView';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

/** The published page with its product, or null. Cached briefly so ad traffic stays light on the API. */
async function getLandingPage(slug: string): Promise<any | null> {
    try {
        const res = await fetch(`${API_BASE}/landing-pages/slug/${encodeURIComponent(slug)}`, {
            next: { revalidate: 60 },
            signal: AbortSignal.timeout(6000),
        });
        if (!res.ok) return null;
        return (await res.json())?.data ?? null;
    } catch {
        return null;
    }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const page = await getLandingPage(decodeSlug((await params).slug));
    if (!page) return { title: 'Offer', robots: { index: false } };
    const title = page.metaTitle || page.headline || page.product?.name || 'Offer';
    const description = page.metaDescription || page.subheadline || '';
    const image = page.heroImage || page.product?.thumbnail;
    return {
        title,
        description,
        openGraph: { title, description, images: image ? [image] : undefined },
    };
}

export default async function LandingPageRoute({ params }: { params: Promise<{ slug: string }> }) {
    const page = await getLandingPage(decodeSlug((await params).slug));
    if (!page) notFound();
    return <LandingView page={page} />;
}
