"use client";

/**
 * Return bag entry — the parcels the courier brings back arrive in a bag. Open a bag here,
 * scan every parcel in it with the barcode / QR scanner (each scan marks that parcel
 * returned and puts its goods back in stock), then close the bag.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { LuPlus, LuScanBarcode, LuPackageOpen } from 'react-icons/lu';
import { useGetReturnBagsQuery, useCreateReturnBagMutation } from '@/redux/api/returnBagApi';
import { PageHeader, Btn, Badge, TableCard, TH, TD, TR, EmptyRow, SkeletonRows, Pager, taka, fmtDateTime } from '@/components/admin/ui';

const PAGE_SIZE = 20;

export default function ReturnBagsPage() {
    const router = useRouter();
    const [page, setPage] = useState(1);
    const { data, isLoading } = useGetReturnBagsQuery({ page, limit: PAGE_SIZE });
    const { data: openData } = useGetReturnBagsQuery({ status: 'open', limit: 5 });
    const [createBag, { isLoading: isCreating }] = useCreateReturnBagMutation();

    const bags = data?.data || [];
    const meta = data?.meta || { total: 0, totalPages: 1 };
    const openBags = openData?.data || [];

    const openNewBag = async () => {
        try {
            const res = await createBag({}).unwrap();
            if (res.data?._id) router.push(`/dashboard/admin/courier/return-bags/${res.data._id}`);
        } catch (e: unknown) {
            toast.error((e as { data?: { message?: string } })?.data?.message || 'Could not open a bag');
        }
    };

    return (
        <div>
            <PageHeader
                title="Return bag entry"
                subtitle="Scan the parcels the courier brought back. Each scan marks the parcel returned and puts its goods back in stock."
                back={{ href: '/dashboard/admin/courier', label: 'Courier parcels' }}
                actions={<Btn variant="primary" icon={<LuPlus size={16} />} onClick={openNewBag} disabled={isCreating}>{isCreating ? 'Opening…' : 'Open a new bag'}</Btn>}
            />

            {openBags.length > 0 && (
                <div className="mb-6 rounded-2xl border border-[var(--color-primary-border)] bg-[var(--color-primary-lightest)] px-4 py-3">
                    <p className="text-sm font-medium text-gray-800">Bags still open:</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {openBags.map((b) => (
                            <Btn key={b._id} icon={<LuScanBarcode size={15} />} href={`/dashboard/admin/courier/return-bags/${b._id}`}>
                                Continue {b.bagNo} ({b.itemCount})
                            </Btn>
                        ))}
                    </div>
                </div>
            )}

            <TableCard>
                <table className="w-full">
                    <thead>
                        <tr>
                            <th className={TH}>Bag</th>
                            <th className={TH}>Status</th>
                            <th className={`${TH} text-right`}>Parcels</th>
                            <th className={`${TH} text-right`}>Order value</th>
                            <th className={TH}>Opened</th>
                            <th className={TH}>Closed</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? <SkeletonRows cols={6} /> : bags.length === 0 ? (
                            <EmptyRow colSpan={6}>
                                <LuPackageOpen size={28} className="mx-auto mb-2 text-gray-300" />
                                No return bags yet. Open one when the courier brings parcels back.
                            </EmptyRow>
                        ) : bags.map((b) => (
                            <tr key={b._id} className={TR}>
                                <td className={TD}>
                                    <Link href={`/dashboard/admin/courier/return-bags/${b._id}`} className="font-semibold text-gray-900 hover:text-[var(--color-primary)]">{b.bagNo}</Link>
                                    {b.note && <p className="mt-0.5 max-w-[240px] truncate text-xs text-gray-400">{b.note}</p>}
                                </td>
                                <td className={TD}>{b.status === 'open' ? <Badge tone="amber">Open</Badge> : <Badge tone="green">Closed</Badge>}</td>
                                <td className={`${TD} text-right`}>{b.itemCount}</td>
                                <td className={`${TD} whitespace-nowrap text-right`}>{taka(b.totalValue)}</td>
                                <td className={`${TD} whitespace-nowrap text-gray-500`}>
                                    {fmtDateTime(b.createdAt)}
                                    {b.createdByName && <span className="block text-xs text-gray-400">{b.createdByName}</span>}
                                </td>
                                <td className={`${TD} whitespace-nowrap text-gray-500`}>
                                    {b.closedAt ? fmtDateTime(b.closedAt) : '—'}
                                    {b.closedByName && <span className="block text-xs text-gray-400">{b.closedByName}</span>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </TableCard>
            <Pager page={page} totalPages={meta.totalPages} total={meta.total} pageSize={PAGE_SIZE} count={bags.length} onPage={setPage} noun="bags" />
        </div>
    );
}
