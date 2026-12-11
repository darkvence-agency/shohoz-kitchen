/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { decodeSlug } from '@/lib/productUrl';
import LandingView from '@/components/landing/LandingView';
import { getSiteContent } from '@/lib/siteContent.server';
import { resolveContactChannels } from '@/utils/contactLinks';
import { brandOf } from '@/components/landing/brand';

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
    const hero = (page.sections || []).find((s: any) => s.type === 'hero')?.data || {};
    const title = page.metaTitle || hero.headline || page.product?.name || 'Offer';
    const description = page.metaDescription || hero.subheadline || '';
    const image = hero.image || page.product?.thumbnail;
    return {
        title,
        description,
        openGraph: { title, description, images: image ? [image] : undefined },
    };
}

export default async function LandingPageRoute({ params }: { params: Promise<{ slug: string }> }) {
    const page = await getLandingPage(decodeSlug((await params).slug));
    if (!page) notFound();
    // The Call button falls back to the shop's own number.
    const site: any = await getSiteContent();
    const { phone } = resolveContactChannels(site);
    return <LandingView page={page} sitePhone={phone} brand={brandOf(site)} />;
}
