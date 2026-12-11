import { Types } from 'mongoose';
import { LandingPage } from './landingPage.model';
import { Order } from '../order/order.model';
import { Product } from '../product/product.model';
import { slugifyName } from '../product/product.sku';
import AppError from '../../utils/AppError';
import { MODES, TEMPLATES, sanitizeSections, sanitizeTheme, withSections } from './landingPage.sections';

// What the public page needs from the product: never cost prices or staff fields.
const PRODUCT_FIELDS = 'name slug sku price originalPrice discount offerStartDate offerEndDate thumbnail images stock status variants colors sizes shippingConfig';

// Fields staff may set; anything else in the request is ignored.
const EDITABLE = [
    'title', 'status', 'product', 'headline', 'subheadline', 'heroImage', 'ctaText', 'offerText', 'offerEndsAt',
    'videoUrl', 'benefits', 'gallery', 'description', 'reviews', 'faqs', 'orderHeading', 'metaTitle', 'metaDescription',
    'mode', 'template', 'theme', 'sections',
] as const;

function pick(payload: Record<string, unknown>) {
    const out: Record<string, unknown> = {};
    for (const k of EDITABLE) if (payload[k] !== undefined) out[k] = payload[k];
    // Empty rows from the form are dropped, not saved.
    if (Array.isArray(out.benefits)) out.benefits = (out.benefits as string[]).map((s) => String(s).trim()).filter(Boolean);
    if (Array.isArray(out.gallery)) out.gallery = (out.gallery as string[]).filter(Boolean);
    if (Array.isArray(out.reviews)) out.reviews = (out.reviews as any[]).filter((r) => r && (String(r.text || '').trim() || String(r.name || '').trim()));
    if (Array.isArray(out.faqs)) out.faqs = (out.faqs as any[]).filter((f) => f && String(f.question || '').trim());
    if (out.offerEndsAt === '') out.offerEndsAt = null;
    // The builder's fields: cleaned value by value (see landingPage.sections.ts).
    if (out.template !== undefined) out.template = (TEMPLATES as readonly string[]).includes(String(out.template)) ? out.template : 'classic';
    if (out.mode !== undefined) out.mode = (MODES as readonly string[]).includes(String(out.mode)) ? out.mode : 'template';
    if (out.theme !== undefined) out.theme = sanitizeTheme(out.theme as Record<string, unknown>);
    if (out.sections !== undefined) out.sections = sanitizeSections(out.sections);
    return out;
}

async function assertProduct(id: unknown) {
    if (!Types.ObjectId.isValid(String(id))) throw new AppError(400, 'Choose the product this page sells');
    if (!(await Product.exists({ _id: id, isDeleted: false }))) throw new AppError(400, 'That product no longer exists');
}

/** A typed slug, tidied; or one built from the title, made unique with -2, -3… */
async function claimSlug(raw: unknown, title: string, excludeId?: string): Promise<string> {
    const typed = slugifyName(String(raw ?? ''));
    const taken = async (slug: string) => Boolean(await LandingPage.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) }));
    if (typed) {
        if (await taken(typed)) throw new AppError(409, `The link /lp/${typed} is already used by another landing page.`);
        return typed;
    }
    const base = slugifyName(title) || 'offer';
    let slug = base;
    for (let n = 2; await taken(slug); n++) slug = `${base}-${n}`;
    return slug;
}

const LandingPageService = {
    /** Staff list, with how many orders each page has brought in. */
    async list() {
        const pages = await LandingPage.find().sort({ updatedAt: -1 }).populate('product', 'name thumbnail').lean();
        const counts = await Order.aggregate([
            { $match: { landingPage: { $in: pages.map((p: any) => p.slug) } } },
            { $group: { _id: '$landingPage', n: { $sum: 1 } } },
        ]);
        const bySlug = new Map(counts.map((c: any) => [c._id, c.n]));
        return pages.map((p: any) => ({ ...p, orderCount: bySlug.get(p.slug) || 0 }));
    },

    async getById(id: string) {
        const page = await LandingPage.findById(id).populate('product', 'name thumbnail price images').lean();
        if (!page) throw new AppError(404, 'Landing page not found');
        return withSections(page);
    },

    /** The public page: published only, and only while its product is on sale. */
    async getPublic(slug: string) {
        const page: any = await LandingPage.findOne({ slug: String(slug).toLowerCase(), status: 'published' })
            .select('-createdBy -title -status')
            .populate('product', PRODUCT_FIELDS)
            .lean();
        if (!page || !page.product || page.product.status !== 'active') throw new AppError(404, 'This offer is not available');
        return withSections(page);
    },

    async create(payload: Record<string, unknown>, actorId?: string) {
        const data = pick(payload);
        await assertProduct(data.product);
        const slug = await claimSlug(payload.slug, String(data.title || ''));
        return LandingPage.create({ ...data, slug, createdBy: actorId || null });
    },

    async update(id: string, payload: Record<string, unknown>) {
        const current: any = await LandingPage.findById(id).select('slug title').lean();
        if (!current) throw new AppError(404, 'Landing page not found');
        const data = pick(payload);
        if (data.product !== undefined) await assertProduct(data.product);
        if (payload.slug !== undefined && String(payload.slug).trim() !== current.slug) {
            data.slug = await claimSlug(payload.slug, String(data.title || current.title), id);
        }
        return LandingPage.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true }).lean();
    },

    async remove(id: string) {
        const page = await LandingPage.findByIdAndDelete(id).lean();
        if (!page) throw new AppError(404, 'Landing page not found');
        return page;
    },

    /** An order's landingPage value: kept only when it names a real landing page. */
    async validSlug(raw: unknown): Promise<string> {
        const slug = String(raw ?? '').trim().toLowerCase().slice(0, 100);
        if (!slug) return '';
        return (await LandingPage.exists({ slug })) ? slug : '';
    },
};

export default LandingPageService;
