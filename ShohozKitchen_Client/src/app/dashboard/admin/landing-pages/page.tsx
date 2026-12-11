"use client";

/** Landing pages: one-product pages for ads, each with its own link and order form. */
import React from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { LuPlus, LuExternalLink, LuPencil, LuTrash2, LuCopy } from 'react-icons/lu';
import { useDeleteLandingPageMutation, useGetLandingPagesQuery } from '@/redux/api/landingPageApi';
import { PageHeader, Btn, Badge, TableCard, TH, TD, TR, EmptyRow, SkeletonRows, RowMenu, fmtDateTime } from '@/components/admin/ui';

export default function LandingPagesPage() {
    const { data, isLoading } = useGetLandingPagesQuery();
    const [remove] = useDeleteLandingPageMutation();
    const pages = data?.data || [];
    const origin = typeof window !== 'undefined' ? window.location.origin : '';

    const onDelete = async (id: string, title: string) => {
        if (!window.confirm(`Delete "${title}"? Its link will stop working. Orders it brought in stay.`)) return;
        try {
            await remove(id).unwrap();
            toast.success('Landing page deleted');
        } catch (err) {
            toast.error((err as { data?: { message?: string } })?.data?.message || 'Could not delete it');
        }
    };

    const copyLink = async (slug: string) => {
        try {
            await navigator.clipboard.writeText(`${origin}/lp/${slug}`);
            toast.success('Link copied');
        } catch {
            toast.error('Could not copy the link');
        }
    };

    return (
        <div>
            <PageHeader
                title="Landing pages"
                subtitle="One-product pages for your ads, with the order form on the same page."
                actions={<Btn variant="primary" icon={<LuPlus size={16} />} href="/dashboard/admin/landing-pages/edit">New landing page</Btn>}
            />
            <TableCard footer={null}>
                <table className="w-full">
                    <thead>
                        <tr>
                            <th className={TH}>Page</th>
                            <th className={TH}>Product</th>
                            <th className={TH}>Status</th>
                            <th className={`${TH} text-right`}>Orders</th>
                            <th className={TH}>Updated</th>
                            <th className={`${TH} w-16`} />
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? <SkeletonRows cols={6} /> : pages.length === 0 ? (
                            <EmptyRow colSpan={6}>No landing pages yet. Make one for the product you advertise.</EmptyRow>
                        ) : pages.map((p) => {
                            const product = typeof p.product === 'object' ? p.product : null;
                            return (
                                <tr key={p._id} className={TR}>
                                    <td className={TD}>
                                        <Link href={`/dashboard/admin/landing-pages/edit?id=${p._id}`} className="font-medium text-gray-900 hover:text-[var(--color-primary)]">{p.title}</Link>
                                        <p className="mt-0.5 break-all text-xs text-gray-400">/lp/{p.slug}</p>
                                    </td>
                                    <td className={`${TD} text-gray-600`}>{product?.name || '—'}</td>
                                    <td className={TD}>
                                        <Badge tone={p.status === 'published' ? 'green' : 'gray'}>{p.status === 'published' ? 'Live' : 'Draft'}</Badge>
                                    </td>
                                    <td className={`${TD} text-right font-medium text-gray-900`}>{p.orderCount || 0}</td>
                                    <td className={`${TD} whitespace-nowrap text-gray-500`}>{p.updatedAt ? fmtDateTime(p.updatedAt) : '—'}</td>
                                    <td className={`${TD} text-right`}>
                                        <RowMenu items={[
                                            { label: 'Edit', icon: <LuPencil size={15} />, href: `/dashboard/admin/landing-pages/edit?id=${p._id}` },
                                            { label: 'Open page', icon: <LuExternalLink size={15} />, href: `/lp/${p.slug}`, hidden: p.status !== 'published' },
                                            { label: 'Copy link', icon: <LuCopy size={15} />, onClick: () => copyLink(p.slug) },
                                            { label: 'Delete', icon: <LuTrash2 size={15} />, danger: true, onClick: () => onDelete(p._id, p.title) },
                                        ]} />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </TableCard>
        </div>
    );
}
