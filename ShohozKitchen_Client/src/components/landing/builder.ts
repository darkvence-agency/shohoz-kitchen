/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The landing page builder's vocabulary, shared by the editor and the public page:
 * section types and their starting content, the three templates, fonts and design
 * defaults. The server cleans every value again (landingPage.sections.ts), so this file
 * decides what staff are offered, not what is allowed.
 */

export type TemplateId = 'classic' | 'bold' | 'story';
export type FontId = 'hind' | 'noto' | 'baloo' | 'anek' | 'poppins';
export type RadiusId = 'rounded' | 'soft' | 'square';
export type SectionType =
    | 'hero' | 'countdown' | 'video' | 'benefits' | 'gallery' | 'text' | 'imageText'
    | 'reviews' | 'faq' | 'trust' | 'call' | 'orderForm';
export type TrustIcon = 'truck' | 'cash' | 'shield' | 'refresh' | 'phone' | 'star' | 'gift' | 'clock';

export interface LandingTheme {
    primary: string;      // '' = the template's colour
    accent: string;       // buttons; '' = the template's colour
    background: string;   // page background; '' = the template's
    font: FontId;
    radius: RadiusId;
    stickyButton: boolean;
    showHeader: boolean;  // the logo bar at the top
}

export interface LandingSection {
    id: string;
    type: SectionType;
    hidden: boolean;
    bg: string;           // '' = the template's background for this section
    data: Record<string, any>;
}

export const newId = () => Math.random().toString(36).slice(2, 12);

/* ─── Fonts ─────────────────────────────────────────────── */

export const FONTS: { id: FontId; label: string; family: string; css: string }[] = [
    { id: 'hind', label: 'Hind Siliguri', family: "'Hind Siliguri', sans-serif", css: 'Hind+Siliguri:wght@400;500;600;700' },
    { id: 'noto', label: 'Noto Sans Bengali', family: "'Noto Sans Bengali', sans-serif", css: 'Noto+Sans+Bengali:wght@400;500;600;700;800' },
    { id: 'baloo', label: 'Baloo Da 2', family: "'Baloo Da 2', sans-serif", css: 'Baloo+Da+2:wght@400;500;600;700;800' },
    { id: 'anek', label: 'Anek Bangla', family: "'Anek Bangla', sans-serif", css: 'Anek+Bangla:wght@400;500;600;700;800' },
    { id: 'poppins', label: 'Poppins (English)', family: "'Poppins', sans-serif", css: 'Poppins:wght@400;500;600;700;800' },
];
export const fontOf = (id?: string) => FONTS.find((f) => f.id === id) || FONTS[0];

export const RADII: { id: RadiusId; label: string; card: string; button: string }[] = [
    { id: 'rounded', label: 'Round', card: '20px', button: '14px' },
    { id: 'soft', label: 'Soft', card: '10px', button: '8px' },
    { id: 'square', label: 'Square', card: '0px', button: '0px' },
];
export const radiusOf = (id?: string) => RADII.find((r) => r.id === id) || RADII[0];

/* ─── Section types ─────────────────────────────────────── */

export interface SectionMeta {
    type: SectionType;
    label: string;
    hint: string;
    /** Can there be more than one? */
    repeatable: boolean;
    make: (ctx: StarterContext) => Record<string, any>;
}

/** What a new section can be pre-filled from. */
export interface StarterContext {
    productName?: string;
    images?: string[];
}

const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

export const SECTIONS: SectionMeta[] = [
    {
        type: 'hero', label: 'Banner', hint: 'Headline, photo, price and the first order button', repeatable: false,
        make: (c) => ({ offerText: '', headline: c.productName || '', subheadline: '', image: c.images?.[0] || '', buttonText: '', showPrice: true }),
    },
    { type: 'countdown', label: 'Countdown', hint: 'Time left on the offer', repeatable: false, make: () => ({ heading: 'অফার শেষ হতে বাকি', endsAt: inDays(3) }) },
    { type: 'video', label: 'Video', hint: 'A YouTube or Facebook video', repeatable: true, make: () => ({ heading: '', url: '' }) },
    {
        type: 'benefits', label: 'Benefits', hint: 'Short points: why buy it', repeatable: true,
        make: () => ({ heading: 'কেন কিনবেন?', style: 'list', items: ['', '', ''] }),
    },
    { type: 'gallery', label: 'Photo gallery', hint: 'Product photos in a grid', repeatable: true, make: (c) => ({ heading: '', columns: 3, images: (c.images || []).slice(0, 6) }) },
    { type: 'text', label: 'Text', hint: 'A heading and a paragraph', repeatable: true, make: () => ({ heading: 'বিস্তারিত', body: '', align: 'left' }) },
    { type: 'imageText', label: 'Image + text', hint: 'A photo beside a short story', repeatable: true, make: (c) => ({ heading: '', body: '', image: c.images?.[1] || c.images?.[0] || '', imageSide: 'left', buttonText: '' }) },
    { type: 'reviews', label: 'Reviews', hint: 'What customers said', repeatable: true, make: () => ({ heading: 'কাস্টমারদের মতামত', items: [{ name: '', text: '', rating: 5, image: '' }] }) },
    { type: 'faq', label: 'Questions', hint: 'Questions and answers', repeatable: true, make: () => ({ heading: 'সাধারণ প্রশ্ন', items: [{ question: '', answer: '' }] }) },
    {
        type: 'trust', label: 'Trust badges', hint: 'Cash on delivery, fast delivery…', repeatable: true,
        make: () => ({
            heading: '',
            items: [
                { icon: 'cash', title: 'ক্যাশ অন ডেলিভারি', text: 'পণ্য হাতে পেয়ে টাকা দিন' },
                { icon: 'truck', title: 'দ্রুত ডেলিভারি', text: 'সারা দেশে হোম ডেলিভারি' },
                { icon: 'shield', title: 'আসল পণ্য', text: 'মান নিয়ে নিশ্চিন্ত থাকুন' },
            ],
        }),
    },
    { type: 'call', label: 'Call button', hint: 'Order by phone', repeatable: true, make: () => ({ heading: 'ফোনে অর্ডার করতে চান?', text: '', phone: '', buttonText: '' }) },
    { type: 'orderForm', label: 'Order form', hint: 'Checkout: product, quantity, address, total', repeatable: false, make: () => ({ heading: '', buttonText: '', note: '' }) },
];
export const sectionMeta = (type: string) => SECTIONS.find((s) => s.type === type) || SECTIONS[0];

export const makeSection = (type: SectionType, ctx: StarterContext = {}, data?: Record<string, any>): LandingSection =>
    ({ id: newId(), type, hidden: false, bg: '', data: data || sectionMeta(type).make(ctx) });

/* ─── Templates ─────────────────────────────────────────── */

export interface TemplateMeta {
    id: TemplateId;
    label: string;
    tagline: string;
    /** Colours used when the design leaves them empty. '' = the site's brand colour. */
    defaults: { primary: string; accent: string; background: string };
    theme: Omit<LandingTheme, 'primary' | 'accent' | 'background'>;
    sections: (ctx: StarterContext) => LandingSection[];
}

export const TEMPLATES: TemplateMeta[] = [
    {
        id: 'classic', label: 'Classic', tagline: 'Clean and bright, photos first, the form at the end. Suits any product.',
        defaults: { primary: '', accent: '', background: '#f6f7f9' },
        theme: { font: 'hind', showHeader: true, radius: 'rounded', stickyButton: true },
        sections: (c) => [
            makeSection('hero', c), makeSection('video', c), makeSection('benefits', c), makeSection('gallery', c),
            makeSection('text', c), makeSection('reviews', c), makeSection('faq', c), makeSection('orderForm', c),
        ],
    },
    {
        id: 'bold', label: 'Bold Offer', tagline: 'Strong colours, big price and a countdown, the form near the top. For sales and ads.',
        defaults: { primary: '#b91c1c', accent: '#facc15', background: '#fff7ed' },
        theme: { font: 'baloo', showHeader: true, radius: 'soft', stickyButton: true },
        sections: (c) => [
            makeSection('hero', c, { ...sectionMeta('hero').make(c), offerText: 'আজকের বিশেষ অফার' }),
            makeSection('countdown', c),
            makeSection('benefits', c, { heading: 'কেন এই অফার মিস করবেন না', style: 'cards', items: ['', '', ''] }),
            makeSection('orderForm', c),
            makeSection('gallery', c), makeSection('reviews', c), makeSection('trust', c), makeSection('faq', c), makeSection('call', c),
        ],
    },
    {
        id: 'story', label: 'Story', tagline: 'Video first, then the problem and the fix, with plenty of reviews. For new or premium products.',
        defaults: { primary: '#0f766e', accent: '', background: '#ffffff' },
        theme: { font: 'anek', showHeader: true, radius: 'soft', stickyButton: true },
        sections: (c) => [
            makeSection('hero', c),
            makeSection('video', c, { heading: 'দেখুন কীভাবে কাজ করে', url: '' }),
            makeSection('imageText', c, { heading: 'সমস্যাটা কী?', body: '', image: c.images?.[1] || c.images?.[0] || '', imageSide: 'left', buttonText: '' }),
            makeSection('imageText', c, { heading: 'সমাধান', body: '', image: c.images?.[2] || c.images?.[0] || '', imageSide: 'right', buttonText: 'এখনই অর্ডার করুন' }),
            makeSection('benefits', c), makeSection('reviews', c), makeSection('trust', c), makeSection('faq', c), makeSection('orderForm', c), makeSection('call', c),
        ],
    },
];
export const templateOf = (id?: string) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

/** A template's starting design: its font and corners, its colours left to follow the template. */
export const templateTheme = (id: TemplateId): LandingTheme => ({ primary: '', accent: '', background: '', ...templateOf(id).theme });

/* ─── Colours ───────────────────────────────────────────── */

/** Black or white text, whichever reads better on a #rrggbb background. */
export function textOn(hex: string): string {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return '#ffffff';
    const [r, g, b] = [m[1], m[2], m[3]].map((x) => {
        const c = parseInt(x, 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#111827' : '#ffffff';
}

/** Is there anything in this section to show a customer? Empty ones stay off the live page. */
export function hasContent(s: LandingSection): boolean {
    const d = s.data || {};
    const filled = (a: unknown) => Array.isArray(a) && a.some((x) => (typeof x === 'string' ? x.trim() : x && Object.values(x).some((v) => typeof v === 'string' && v.trim())));
    switch (s.type) {
        case 'hero': case 'orderForm': case 'call': return true;
        case 'countdown': return !!d.endsAt && new Date(d.endsAt).getTime() > Date.now();
        case 'video': return !!String(d.url || '').trim();
        case 'benefits': return filled(d.items);
        case 'gallery': return filled(d.images);
        case 'text': return !!String(d.body || '').trim();
        case 'imageText': return !!String(d.body || '').trim() || !!d.image;
        case 'reviews': case 'faq': case 'trust': return filled(d.items);
        default: return false;
    }
}
