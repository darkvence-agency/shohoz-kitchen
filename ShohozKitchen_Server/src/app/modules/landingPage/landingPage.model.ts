import { Schema, model } from 'mongoose';

// ── Landing pages ────────────────────────────────────────────────────
// One-product pages for ads: a banner, video, benefits, photos, reviews, FAQ and an
// order form on the same page, at /lp/<slug>. Every section is optional and shows only
// when it has content. Orders placed from one carry its slug (order.landingPage).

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

        metaTitle: { type: String, default: '', trim: true, maxlength: 120 },
        metaDescription: { type: String, default: '', trim: true, maxlength: 300 },

        createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    },
    { timestamps: true },
);

export const LandingPage = model('LandingPage', landingPageSchema);
