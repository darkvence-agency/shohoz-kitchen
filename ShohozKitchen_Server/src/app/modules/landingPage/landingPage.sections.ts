/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomBytes } from 'crypto';

// ── Landing page builder: templates, design and sections ─────────────
// A page is a list of sections staff can reorder, hide, duplicate and fill in, drawn in
// one of three templates (the overall look), with a few design choices on top. Every
// value is whitelisted and clamped here, so what reaches the public page is plain text,
// http(s) image links, #rrggbb colours and known option names, never markup or CSS.

export const TEMPLATES = ['classic', 'bold', 'story'] as const;
/** template: built from ready sections. free: WordPress-style rows of elements. */
export const MODES = ['template', 'free'] as const;
export const SECTION_TYPES = [
    'hero', 'countdown', 'video', 'benefits', 'gallery', 'text', 'imageText',
    'reviews', 'faq', 'trust', 'call', 'orderForm', 'row',
] as const;
export const FONTS = ['hind', 'noto', 'baloo', 'anek', 'poppins'] as const;
export const RADII = ['rounded', 'soft', 'square'] as const;
export const TRUST_ICONS = ['truck', 'cash', 'shield', 'refresh', 'phone', 'star', 'gift', 'clock'] as const;

export const MAX_SECTIONS = 40;

type Obj = Record<string, any>;

const str = (v: unknown, max: number) => String(v ?? '').slice(0, max).trim();
const longText = (v: unknown, max: number) => String(v ?? '').replace(/\r\n/g, '\n').slice(0, max).trim();
const oneOf = <T extends readonly string[]>(v: unknown, list: T, fallback: T[number]): T[number] =>
    (list as readonly string[]).includes(String(v)) ? (String(v) as T[number]) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
/** #rrggbb, or '' for "use the template's colour". */
export const color = (v: unknown) => (/^#[0-9a-f]{6}$/i.test(String(v ?? '').trim()) ? String(v).trim().toLowerCase() : '');
/** An uploaded image or any http(s) image link; anything else (javascript:, data:) is dropped. */
const imageUrl = (v: unknown) => {
    const s = String(v ?? '').trim().slice(0, 500);
    return /^(https?:\/\/|\/)[^\s"'<>]*$/i.test(s) && !s.startsWith('//') ? s : '';
};
const isoDate = (v: unknown) => {
    if (!v) return '';
    const d = new Date(String(v));
    return isNaN(d.getTime()) ? '' : d.toISOString();
};
const list = <T>(v: unknown, max: number, each: (x: any) => T | null): T[] =>
    (Array.isArray(v) ? v : []).slice(0, max).map(each).filter((x): x is T => x !== null);

export const newSectionId = () => randomBytes(5).toString('hex');

// ── Rows of elements (the free, WordPress-style builder) ──
// A row has 1-3 columns; each column holds elements (heading, text, image, button…)
// dropped in by staff. Same rules as sections: known names, plain text, safe links.

export const ROW_LAYOUTS = ['1', '1-1', '1-1-1', '1-2', '2-1'] as const;
export const ELEMENT_TYPES = [
    'heading', 'text', 'image', 'button', 'video', 'list', 'iconBox', 'badge', 'price', 'countdown', 'spacer', 'divider', 'review',
] as const;
const MAX_ELEMENTS_PER_ROW = 60;
const ALIGN = ['left', 'center', 'right'] as const;
/** A link a button may open: http(s) only, so no javascript: or data: links. */
const webUrl = (v: unknown) => {
    const s = String(v ?? '').trim().slice(0, 500);
    return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
};
const num = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const ELEMENT: Record<string, (d: Obj) => Obj> = {
    heading: (d) => ({
        text: str(d.text, 200), tag: oneOf(d.tag, ['h1', 'h2', 'h3'] as const, 'h2'),
        size: oneOf(d.size, ['sm', 'md', 'lg', 'xl'] as const, 'lg'), align: oneOf(d.align, ALIGN, 'left'), color: color(d.color),
    }),
    text: (d) => ({ text: longText(d.text, 3000), size: oneOf(d.size, ['sm', 'md', 'lg'] as const, 'md'), align: oneOf(d.align, ALIGN, 'left'), color: color(d.color) }),
    image: (d) => ({
        src: imageUrl(d.src), alt: str(d.alt, 120), width: oneOf(d.width, ['full', 'lg', 'md', 'sm'] as const, 'full'),
        align: oneOf(d.align, ALIGN, 'center'), rounded: bool(d.rounded, true), shadow: bool(d.shadow, false), toOrder: bool(d.toOrder, false),
    }),
    button: (d) => ({
        text: str(d.text, 60), action: oneOf(d.action, ['order', 'call', 'link'] as const, 'order'), url: webUrl(d.url),
        phone: str(d.phone, 20).replace(/[^\d+]/g, ''), align: oneOf(d.align, ['left', 'center', 'right', 'full'] as const, 'left'),
        style: oneOf(d.style, ['solid', 'outline'] as const, 'solid'), size: oneOf(d.size, ['md', 'lg'] as const, 'lg'), color: color(d.color),
    }),
    video: (d) => ({ url: str(d.url, 500) }),
    list: (d) => ({
        items: list(d.items, 20, (x) => str(x, 200) || null), icon: oneOf(d.icon, ['check', 'star', 'dot', 'arrow'] as const, 'check'),
        size: oneOf(d.size, ['md', 'lg'] as const, 'md'),
    }),
    iconBox: (d) => ({ icon: oneOf(d.icon, TRUST_ICONS, 'shield'), title: str(d.title, 80), text: longText(d.text, 300), align: oneOf(d.align, ['left', 'center'] as const, 'center') }),
    badge: (d) => ({ text: str(d.text, 60), align: oneOf(d.align, ALIGN, 'left'), color: color(d.color) }),
    price: (d) => ({ align: oneOf(d.align, ALIGN, 'left'), size: oneOf(d.size, ['md', 'lg'] as const, 'lg'), showSaving: bool(d.showSaving, true) }),
    countdown: (d) => ({ heading: str(d.heading, 160), endsAt: isoDate(d.endsAt), align: oneOf(d.align, ALIGN, 'center') }),
    spacer: (d) => ({ height: num(d.height, 8, 200, 40) }),
    divider: (d) => ({ style: oneOf(d.style, ['solid', 'dashed', 'dotted'] as const, 'solid'), width: oneOf(d.width, ['full', 'short'] as const, 'full'), color: color(d.color) }),
    review: (d) => ({ name: str(d.name, 80), text: longText(d.text, 600), rating: num(d.rating, 1, 5, 5), image: imageUrl(d.image) }),
};
const HIDE_ON = ['', 'mobile', 'desktop'] as const;
const cleanId = (v: unknown) => str(v, 20).replace(/[^\w-]/g, '');

function sanitizeRow(d: Obj): Obj {
    const layout = oneOf(d.layout, ROW_LAYOUTS, '1');
    const count = layout.split('-').length;
    const seen = new Set<string>();
    let total = 0;
    const columns = Array.from({ length: count }, (_, i) => {
        const c = Array.isArray(d.columns) ? d.columns[i] : null;
        const elements = list(c?.elements, 30, (e) => {
            if (!e || typeof e !== 'object' || !(ELEMENT_TYPES as readonly string[]).includes(String(e.type))) return null;
            if (++total > MAX_ELEMENTS_PER_ROW) return null;
            let id = cleanId(e.id);
            if (!id || seen.has(id)) id = newSectionId();
            seen.add(id);
            return { id, type: String(e.type), hideOn: oneOf(e.hideOn, HIDE_ON, ''), data: ELEMENT[String(e.type)](e.data && typeof e.data === 'object' ? e.data : {}) };
        });
        return { id: cleanId(c?.id) || newSectionId(), elements };
    });
    return {
        layout,
        width: oneOf(d.width, ['narrow', 'medium', 'wide', 'full'] as const, 'wide'),
        padding: oneOf(d.padding, ['none', 'sm', 'md', 'lg'] as const, 'md'),
        valign: oneOf(d.valign, ['top', 'center'] as const, 'center'),
        bgImage: imageUrl(d.bgImage),
        overlay: num(d.overlay, 0, 85, 0),
        columns,
    };
}

/** Each section type's fields, cleaned. Unknown keys are dropped. */
const SANITIZE: Record<string, (d: Obj) => Obj> = {
    hero: (d) => ({
        offerText: str(d.offerText, 160), headline: str(d.headline, 160), subheadline: longText(d.subheadline, 400),
        image: imageUrl(d.image), buttonText: str(d.buttonText, 40), showPrice: bool(d.showPrice, true), showBadges: bool(d.showBadges, true),
    }),
    countdown: (d) => ({ heading: str(d.heading, 160), endsAt: isoDate(d.endsAt) }),
    video: (d) => ({ heading: str(d.heading, 160), url: str(d.url, 500) }),
    benefits: (d) => ({
        heading: str(d.heading, 160), style: oneOf(d.style, ['list', 'cards'] as const, 'list'),
        items: list(d.items, 20, (x) => str(x, 200) || null),
    }),
    gallery: (d) => ({
        heading: str(d.heading, 160), columns: Number(d.columns) === 2 ? 2 : 3,
        images: list(d.images, 12, (x) => imageUrl(x) || null),
    }),
    text: (d) => ({ heading: str(d.heading, 160), body: longText(d.body, 5000), align: oneOf(d.align, ['left', 'center'] as const, 'left') }),
    imageText: (d) => ({
        heading: str(d.heading, 160), body: longText(d.body, 3000), image: imageUrl(d.image),
        imageSide: oneOf(d.imageSide, ['left', 'right'] as const, 'left'), buttonText: str(d.buttonText, 40),
    }),
    reviews: (d) => ({
        heading: str(d.heading, 160),
        items: list(d.items, 20, (r) => {
            const item = { name: str(r?.name, 80), text: longText(r?.text, 600), rating: Math.min(5, Math.max(1, Math.round(Number(r?.rating) || 5))), image: imageUrl(r?.image) };
            return item.name || item.text || item.image ? item : null;
        }),
    }),
    faq: (d) => ({
        heading: str(d.heading, 160),
        items: list(d.items, 20, (f) => {
            const item = { question: str(f?.question, 200), answer: longText(f?.answer, 1000) };
            return item.question ? item : null;
        }),
    }),
    trust: (d) => ({
        heading: str(d.heading, 160),
        items: list(d.items, 8, (t) => {
            const item = { icon: oneOf(t?.icon, TRUST_ICONS, 'shield'), title: str(t?.title, 60), text: str(t?.text, 160) };
            return item.title || item.text ? item : null;
        }),
    }),
    call: (d) => ({ heading: str(d.heading, 160), text: longText(d.text, 300), phone: str(d.phone, 20).replace(/[^\d+]/g, ''), buttonText: str(d.buttonText, 40) }),
    orderForm: (d) => ({ heading: str(d.heading, 160), buttonText: str(d.buttonText, 40), note: str(d.note, 200) }),
    row: sanitizeRow,
};

export function sanitizeTheme(t: Obj | undefined) {
    const theme = t && typeof t === 'object' ? t : {};
    return {
        primary: color(theme.primary),
        accent: color(theme.accent),
        background: color(theme.background),
        font: oneOf(theme.font, FONTS, 'hind'),
        radius: oneOf(theme.radius, RADII, 'rounded'),
        stickyButton: bool(theme.stickyButton, true),
        showHeader: bool(theme.showHeader, true),
    };
}

/**
 * The page's sections, cleaned. There is always exactly one order form and it can't be
 * hidden — the page exists to take orders — so a missing one is added at the end and
 * extra copies are dropped.
 */
export function sanitizeSections(raw: unknown) {
    const seen = new Set<string>();
    let hasForm = false;
    const out: Obj[] = [];
    for (const s of (Array.isArray(raw) ? raw : []).slice(0, MAX_SECTIONS)) {
        if (!s || typeof s !== 'object') continue;
        const type = String((s as Obj).type);
        if (!(SECTION_TYPES as readonly string[]).includes(type)) continue;
        if (type === 'orderForm') {
            if (hasForm) continue;
            hasForm = true;
        }
        let id = str((s as Obj).id, 20).replace(/[^\w-]/g, '');
        if (!id || seen.has(id)) id = newSectionId();
        seen.add(id);
        out.push({
            id,
            type,
            hidden: type === 'orderForm' ? false : Boolean((s as Obj).hidden),
            bg: color((s as Obj).bg),
            data: SANITIZE[type]((s as Obj).data && typeof (s as Obj).data === 'object' ? (s as Obj).data : {}),
        });
    }
    if (!hasForm) out.push({ id: newSectionId(), type: 'orderForm', hidden: false, bg: '', data: SANITIZE.orderForm({}) });
    return out;
}

/**
 * A page saved before the builder (flat fields, no sections) as builder sections, in the
 * order the old page showed them, in the Classic template. Not written back: the page is
 * stored in the new shape the first time staff save it.
 */
export function legacySections(p: Obj) {
    const s = (type: string, data: Obj) => ({ id: newSectionId(), type, hidden: false, bg: '', data });
    return sanitizeSections([
        s('hero', { offerText: p.offerText, headline: p.headline, subheadline: p.subheadline, image: p.heroImage, buttonText: p.ctaText, showPrice: true }),
        ...(p.offerEndsAt ? [s('countdown', { heading: '', endsAt: p.offerEndsAt })] : []),
        s('video', { heading: '', url: p.videoUrl }),
        s('benefits', { heading: 'কেন কিনবেন?', style: 'list', items: p.benefits }),
        // The old page showed the product's own photos when it had none of its own.
        s('gallery', { heading: '', columns: 3, images: p.gallery?.length ? p.gallery : p.product?.images }),
        s('text', { heading: 'বিস্তারিত', body: p.description, align: 'left' }),
        s('reviews', { heading: 'কাস্টমারদের মতামত', items: p.reviews }),
        s('faq', { heading: 'সাধারণ প্রশ্ন', items: p.faqs }),
        s('orderForm', { heading: p.orderHeading, buttonText: '', note: '' }),
    ]);
}

/** A page as the editor and the public page read it: always in the builder's shape. */
export function withSections<T extends Obj>(page: T): T & { mode: string; template: string; theme: Obj; sections: Obj[] } {
    const hasSections = Array.isArray(page.sections) && page.sections.length > 0;
    return {
        ...page,
        mode: oneOf(page.mode, MODES, 'template'),
        template: oneOf(page.template, TEMPLATES, 'classic'),
        theme: sanitizeTheme(page.theme),
        sections: hasSections ? page.sections : legacySections(page),
    };
}
