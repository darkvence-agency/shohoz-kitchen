import { baseApi } from './baseApi';
import type { LandingSection, LandingTheme, PageMode, TemplateId } from '@/components/landing/builder';

export interface ILandingReview { name: string; text: string; rating: number; image: string }
export interface ILandingFaq { question: string; answer: string }

/** A one-product page for ads, at /lp/<slug> (Backend: /api/landing-pages). */
export interface ILandingPage {
    _id: string;
    title: string;
    slug: string;
    status: 'draft' | 'published';
    product: { _id: string; name: string; thumbnail?: string; price?: number } | string;
    createdAt?: string;
    headline: string;
    subheadline: string;
    heroImage: string;
    ctaText: string;
    offerText: string;
    offerEndsAt: string | null;
    videoUrl: string;
    benefits: string[];
    gallery: string[];
    description: string;
    reviews: ILandingReview[];
    faqs: ILandingFaq[];
    orderHeading: string;
    metaTitle: string;
    metaDescription: string;
    // The builder (the flat fields above are the pre-builder shape, read-only now)
    mode?: PageMode;
    template: TemplateId;
    theme: LandingTheme;
    sections: LandingSection[];
    orderCount?: number;
    updatedAt?: string;
}

export type LandingPageInput = Omit<ILandingPage, '_id' | 'product' | 'orderCount' | 'updatedAt'> & { product: string };

export const landingPageApi = baseApi.injectEndpoints({
    endpoints: (builder) => ({
        getLandingPages: builder.query<{ data?: ILandingPage[] }, void>({
            query: () => '/landing-pages',
            providesTags: ['LandingPages'],
        }),
        getLandingPage: builder.query<{ data?: ILandingPage }, string>({
            query: (id) => `/landing-pages/${id}`,
            providesTags: ['LandingPages'],
        }),
        createLandingPage: builder.mutation<{ data?: ILandingPage }, Partial<LandingPageInput>>({
            query: (body) => ({ url: '/landing-pages', method: 'POST', body }),
            invalidatesTags: ['LandingPages'],
        }),
        updateLandingPage: builder.mutation<{ data?: ILandingPage }, { id: string; data: Partial<LandingPageInput> }>({
            query: ({ id, data }) => ({ url: `/landing-pages/${id}`, method: 'PATCH', body: data }),
            invalidatesTags: ['LandingPages'],
        }),
        deleteLandingPage: builder.mutation<{ data?: ILandingPage }, string>({
            query: (id) => ({ url: `/landing-pages/${id}`, method: 'DELETE' }),
            invalidatesTags: ['LandingPages'],
        }),
    }),
});

export const {
    useGetLandingPagesQuery,
    useGetLandingPageQuery,
    useCreateLandingPageMutation,
    useUpdateLandingPageMutation,
    useDeleteLandingPageMutation,
} = landingPageApi;
