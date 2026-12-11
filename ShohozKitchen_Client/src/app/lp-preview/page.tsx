import type { Metadata } from 'next';
import PreviewFrame from './PreviewFrame';
import { getSiteContent } from '@/lib/siteContent.server';
import { brandOf } from '@/components/landing/brand';

// The landing page editor's live preview, loaded in an iframe so phone and desktop
// widths lay out as they really will. It shows only what the editor posts to it.
export const metadata: Metadata = { title: 'Preview', robots: { index: false, follow: false } };

export default async function LandingPreviewPage() {
    return <PreviewFrame brand={brandOf(await getSiteContent())} />;
}
