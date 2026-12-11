import { Schema, model } from 'mongoose';

// ── Landing pages ────────────────────────────────────────────────────
// One-product pages for ads at /lp/<slug>, built from sections (see landingPage.sections.ts)
// in one of three templates, with the order form on the page. Orders placed from one
// carry its slug (order.landingPage).
//
// The flat content fields (headline … orderHeading) are the pre-builder shape. They are
// kept so pages saved before the builder still open; withSections() turns them into
// sections on read, and the editor saves sections from then on.

const reviewSchema = new Schema(
    {
        name: { type: String, default: '', trim: true, maxlength: 80 },
        text: { type: String, default: '', trim: true, maxlength: 600 },
        rating: { type: Number, default: 5, min: 1, max: 5 },
        image: { type: String, default: '' },
    },
    { _id: false },
);

const faqSchema = new Schema(
    {
        question: { type: String, default: '', trim: true, maxlength: 200 },
        answer: { type: String, default: '', trim: true, maxlength: 1000 },
    },
    { _id: false },
);

const sectionSchema = new Schema(
    {
        id: { type: String, required: true },
        type: { type: String, required: true },
        hidden: { type: Boolean, default: false },
        bg: { type: String, default: '' },
        data: { type: Schema.Types.Mixed, default: () => ({}) },
    },
    { _id: false, minimize: false },
);

const landingPageSchema = new Schema(
    {
        title: { type: String, required: true, trim: true, maxlength: 120 },   // staff's own name for it
        slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
        status: { type: String, enum: ['draft', 'published'], default: 'draft' },
        product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },

        headline: { type: String, default: '', trim: true, maxlength: 160 },
        subheadline: { type: String, default: '', trim: true, maxlength: 300 },
        heroImage: { type: String, default: '' },
        ctaText: { type: String, default: '', trim: true, maxlength: 40 },
        offerText: { type: String, default: '', trim: true, maxlength: 160 },
        offerEndsAt: { type: Date, default: null },                           // countdown, when set

        videoUrl: { type: String, default: '', trim: true, maxlength: 500 },
        benefits: { type: [String], default: [] },
        gallery: { type: [String], default: [] },
        description: { type: String, default: '', maxlength: 5000 },
        reviews: { type: [reviewSchema], default: [] },
        faqs: { type: [faqSchema], default: [] },
        orderHeading: { type: String, default: '', trim: true, maxlength: 160 },

        mode: { type: String, enum: ['template', 'free'], default: 'template' },   // free = rows of elements
        template: { type: String, enum: ['classic', 'bold', 'story'], default: 'classic' },
        theme: { type: Schema.Types.Mixed, default: () => ({}) },      // sanitizeTheme()
        sections: { type: [sectionSchema], default: [] },              // sanitizeSections()

        metaTitle: { type: String, default: '', trim: true, maxlength: 120 },
        metaDescription: { type: String, default: '', trim: true, maxlength: 300 },

        createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    },
    { timestamps: true },
);

export const LandingPage = model('LandingPage', landingPageSchema);
