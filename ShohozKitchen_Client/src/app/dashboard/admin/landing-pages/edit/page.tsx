"use client";

/**
 * Create or edit a landing page (?id= to edit). Every section is optional: the public page
 * shows only the ones that have content. The order form is always on the page.
 */
import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { LuPlus, LuTrash2, LuExternalLink } from 'react-icons/lu';
import {
    useCreateLandingPageMutation, useGetLandingPageQuery, useUpdateLandingPageMutation,
    type ILandingFaq, type ILandingReview, type LandingPageInput,
} from '@/redux/api/landingPageApi';
import { useGetProductsQuery } from '@/redux/api/productApi';
import { SingleImageUploader, MultipleImageUploader } from '@/components/ui/ImageUploader';
import { PageHeader, Btn, Card, Field, INPUT, TEXTAREA, Toggle } from '@/components/admin/ui';

type Form = Omit<LandingPageInput, 'offerEndsAt'> & { offerEndsAt: string };

const EMPTY: Form = {
    title: '', slug: '', status: 'draft', product: '',
    headline: '', subheadline: '', heroImage: '', ctaText: '', offerText: '', offerEndsAt: '',
    videoUrl: '', benefits: [''], gallery: [], description: '', reviews: [], faqs: [],
    orderHeading: '', metaTitle: '', metaDescription: '',
};

// <input type="datetime-local"> works in local time without a zone; the API stores ISO.
const toLocalInput = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const apiError = (err: unknown) => {
    const d = (err as { data?: { message?: string; errorMessages?: { path?: string; message?: string }[] } })?.data;
    const first = d?.errorMessages?.[0];
    return first?.message ? `${first.path ? `${first.path}: ` : ''}${first.message}` : d?.message;
};

export default function Page() {
    return <Suspense fallback={null}><LandingPageEditor /></Suspense>;
}

/** Loads the page being edited, then hands its values to the form (fresh state per page). */
function LandingPageEditor() {
    const id = useSearchParams().get('id') || '';
    const { data, isLoading, isError } = useGetLandingPageQuery(id, { skip: !id });
    if (id && isLoading) return <div className="p-10 text-center text-gray-400">Loading…</div>;
    if (id && (isError || !data?.data)) return <div className="p-10 text-center text-gray-500">This landing page could not be loaded.</div>;
    const p = data?.data;
    const initial: Form = p
        ? {
            ...EMPTY,
            ...p,
            product: typeof p.product === 'object' ? p.product._id : p.product,
            offerEndsAt: toLocalInput(p.offerEndsAt),
            benefits: p.benefits?.length ? p.benefits : [''],
        }
        : EMPTY;
    return <EditorForm key={p?._id || 'new'} id={id} initial={initial} liveSlug={p?.status === 'published' ? p.slug : ''} />;
}

function EditorForm({ id, initial, liveSlug }: { id: string; initial: Form; liveSlug: string }) {
    const router = useRouter();
    const { data: productsData } = useGetProductsQuery({ limit: 200, sort: 'name', fields: 'name,price' });
    const [create, { isLoading: creating }] = useCreateLandingPageMutation();
    const [update, { isLoading: updating }] = useUpdateLandingPageMutation();
    const [form, setForm] = useState<Form>(initial);
    const products: { _id: string; name: string }[] = productsData?.data || [];
    const saving = creating || updating;

    const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
    const setReview = (i: number, patch: Partial<ILandingReview>) =>
        set('reviews', form.reviews.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    const setFaq = (i: number, patch: Partial<ILandingFaq>) =>
        set('faqs', form.faqs.map((f, j) => (j === i ? { ...f, ...patch } : f)));

    const save = async () => {
        if (!form.title.trim()) return toast.error('Give the page a name');
        if (!form.product) return toast.error('Choose the product this page sells');
        const payload = { ...form, offerEndsAt: form.offerEndsAt ? new Date(form.offerEndsAt).toISOString() : null };
        try {
            if (id) {
                await update({ id, data: payload }).unwrap();
                toast.success('Landing page saved');
            } else {
                const res = await create(payload).unwrap();
                toast.success('Landing page created');
                if (res.data?._id) router.replace(`/dashboard/admin/landing-pages/edit?id=${res.data._id}`);
            }
        } catch (err) {
            toast.error(apiError(err) || 'Could not save the landing page', { duration: 6000 });
        }
    };

    const live = liveSlug ? `/lp/${liveSlug}` : '';

    return (
        <div className="max-w-4xl">
            <PageHeader
                title={id ? 'Edit landing page' : 'New landing page'}
                back={{ href: '/dashboard/admin/landing-pages', label: 'Landing pages' }}
                actions={<>
                    {live && <Btn icon={<LuExternalLink size={15} />} href={live}>Open page</Btn>}
                    <Btn variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Btn>
                </>}
            />

            <div className="space-y-5">
                <Card title="Page">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Name (only you see it)" required>
                            <input className={INPUT} value={form.title} maxLength={120} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Dal cutter — Facebook ad" />
                        </Field>
                        <Field label="Product" required>
                            <select className={INPUT} value={form.product} onChange={(e) => set('product', e.target.value)}>
                                <option value="">Choose a product…</option>
                                {products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Link" hint={`/lp/${form.slug || '(built from the name)'}`}>
                            <input className={INPUT} value={form.slug} maxLength={100} onChange={(e) => set('slug', e.target.value)} placeholder="e.g. dal-cutter" />
                        </Field>
                        <div className="flex items-end pb-2">
                            <div className="w-full">
                                <Toggle label={<span className="font-medium text-gray-800">Live (anyone with the link can see it)</span>}
                                    checked={form.status === 'published'} onChange={(v) => set('status', v ? 'published' : 'draft')} />
                            </div>
                        </div>
                    </div>
                </Card>

                <Card title="Banner" description="The top of the page: what people see first.">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-4">
                            <Field label="Headline"><input className={INPUT} value={form.headline} maxLength={160} onChange={(e) => set('headline', e.target.value)} placeholder="e.g. এক টানে ডাল কাটুন!" /></Field>
                            <Field label="Sub-headline"><textarea className={TEXTAREA} rows={2} value={form.subheadline} maxLength={300} onChange={(e) => set('subheadline', e.target.value)} /></Field>
                            <Field label="Button text" hint="Empty = এখনই অর্ডার করুন"><input className={INPUT} value={form.ctaText} maxLength={40} onChange={(e) => set('ctaText', e.target.value)} /></Field>
                        </div>
                        <SingleImageUploader label="Banner image" value={form.heroImage} onChange={(url) => set('heroImage', url)} hint="Wide photo of the product" />
                    </div>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <Field label="Offer line" hint="e.g. আজকের অফার: ফ্রি ডেলিভারি"><input className={INPUT} value={form.offerText} maxLength={160} onChange={(e) => set('offerText', e.target.value)} /></Field>
                        <Field label="Offer ends (shows a countdown)" hint="Empty = no countdown">
                            <input type="datetime-local" className={INPUT} value={form.offerEndsAt} onChange={(e) => set('offerEndsAt', e.target.value)} />
                        </Field>
                    </div>
                </Card>

                <Card title="Video" description="A YouTube or Facebook video link.">
                    <input className={INPUT} value={form.videoUrl} maxLength={500} onChange={(e) => set('videoUrl', e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
                </Card>

                <Card title="Why buy it" description="Short points, one per line.">
                    <div className="space-y-2">
                        {form.benefits.map((b, i) => (
                            <div key={i} className="flex gap-2">
                                <input className={INPUT} value={b} maxLength={200} onChange={(e) => set('benefits', form.benefits.map((x, j) => (j === i ? e.target.value : x)))} placeholder="e.g. মরিচা ধরে না" />
                                <button type="button" aria-label="Remove" onClick={() => set('benefits', form.benefits.filter((_, j) => j !== i))} className="px-2 text-gray-400 hover:text-red-600"><LuTrash2 size={16} /></button>
                            </div>
                        ))}
                        {form.benefits.length < 20 && <Btn variant="ghost" icon={<LuPlus size={15} />} onClick={() => set('benefits', [...form.benefits, ''])}>Add a point</Btn>}
                    </div>
                </Card>

                <Card title="Photos">
                    <MultipleImageUploader label="Product photos" values={form.gallery} max={12} onChange={(urls) => set('gallery', urls)} />
                </Card>

                <Card title="Details">
                    <textarea className={TEXTAREA} rows={6} value={form.description} maxLength={5000} onChange={(e) => set('description', e.target.value)} placeholder="Size, material, how to use…" />
                </Card>

                <Card title="Customer reviews">
                    <div className="space-y-4">
                        {form.reviews.map((r, i) => (
                            <div key={i} className="grid gap-3 rounded-xl border border-gray-100 p-3 sm:grid-cols-[1fr_120px_auto]">
                                <input className={INPUT} value={r.name} maxLength={80} onChange={(e) => setReview(i, { name: e.target.value })} placeholder="Name" />
                                <select className={INPUT} value={r.rating} onChange={(e) => setReview(i, { rating: Number(e.target.value) })}>
                                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}
                                </select>
                                <button type="button" aria-label="Remove review" onClick={() => set('reviews', form.reviews.filter((_, j) => j !== i))} className="px-2 text-gray-400 hover:text-red-600"><LuTrash2 size={16} /></button>
                                <textarea className={`${TEXTAREA} sm:col-span-3`} rows={2} value={r.text} maxLength={600} onChange={(e) => setReview(i, { text: e.target.value })} placeholder="What they said" />
                            </div>
                        ))}
                        {form.reviews.length < 20 && <Btn variant="ghost" icon={<LuPlus size={15} />} onClick={() => set('reviews', [...form.reviews, { name: '', text: '', rating: 5, image: '' }])}>Add a review</Btn>}
                    </div>
                </Card>

                <Card title="Questions & answers">
                    <div className="space-y-4">
                        {form.faqs.map((f, i) => (
                            <div key={i} className="space-y-2 rounded-xl border border-gray-100 p-3">
                                <div className="flex gap-2">
                                    <input className={INPUT} value={f.question} maxLength={200} onChange={(e) => setFaq(i, { question: e.target.value })} placeholder="Question" />
                                    <button type="button" aria-label="Remove question" onClick={() => set('faqs', form.faqs.filter((_, j) => j !== i))} className="px-2 text-gray-400 hover:text-red-600"><LuTrash2 size={16} /></button>
                                </div>
                                <textarea className={TEXTAREA} rows={2} value={f.answer} maxLength={1000} onChange={(e) => setFaq(i, { answer: e.target.value })} placeholder="Answer" />
                            </div>
                        ))}
                        {form.faqs.length < 20 && <Btn variant="ghost" icon={<LuPlus size={15} />} onClick={() => set('faqs', [...form.faqs, { question: '', answer: '' }])}>Add a question</Btn>}
                    </div>
                </Card>

                <Card title="Order form & sharing">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Order form heading" hint="Empty = অর্ডার করতে নিচের ফর্মটি পূরণ করুন">
                            <input className={INPUT} value={form.orderHeading} maxLength={160} onChange={(e) => set('orderHeading', e.target.value)} />
                        </Field>
                        <Field label="Title when shared" hint="Empty = the headline">
                            <input className={INPUT} value={form.metaTitle} maxLength={120} onChange={(e) => set('metaTitle', e.target.value)} />
                        </Field>
                        <Field label="Description when shared" className="sm:col-span-2">
                            <textarea className={TEXTAREA} rows={2} value={form.metaDescription} maxLength={300} onChange={(e) => set('metaDescription', e.target.value)} />
                        </Field>
                    </div>
                </Card>

                <div className="flex justify-end pb-8">
                    <Btn variant="primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save landing page'}</Btn>
                </div>
            </div>
        </div>
    );
}
