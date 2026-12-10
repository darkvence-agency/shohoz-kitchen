"use client";

/**
 * Block list: phone numbers and IP addresses that may not order on the website. The
 * customer is asked to call instead; staff can still take their order from the dashboard.
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { LuBan, LuTrash2 } from 'react-icons/lu';
import { useAddBlockedMutation, useGetBlocklistQuery, useRemoveBlockedMutation } from '@/redux/api/blocklistApi';
import {
    PageHeader, Btn, Badge, Card, Field, INPUT, TableCard, TH, TD, TR, EmptyRow, SkeletonRows,
    FilterBar, SearchInput, SelectPill, fmtDateTime,
} from '@/components/admin/ui';

const apiMessage = (err: unknown) => (err as { data?: { message?: string; errorMessages?: { message?: string }[] } })?.data;

export default function BlockListPage() {
    const [kind, setKind] = useState<'phone' | 'ip'>('phone');
    const [value, setValue] = useState('');
    const [reason, setReason] = useState('');
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');

    const { data, isLoading } = useGetBlocklistQuery({ kind: filter !== 'all' ? filter : undefined, search: search.trim() || undefined });
    const [add, { isLoading: adding }] = useAddBlockedMutation();
    const [remove] = useRemoveBlockedMutation();
    const rows = data?.data || [];

    const onAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!value.trim()) return;
        try {
            await add({ kind, value: value.trim(), reason: reason.trim() || undefined }).unwrap();
            toast.success(`${value.trim()} blocked`);
            setValue('');
            setReason('');
        } catch (err) {
            const d = apiMessage(err);
            toast.error(d?.errorMessages?.[0]?.message || d?.message || 'Could not block it');
        }
    };

    const onRemove = async (id: string, v: string) => {
        if (!window.confirm(`Unblock ${v}? They will be able to order on the website again.`)) return;
        try {
            await remove(id).unwrap();
            toast.success(`${v} unblocked`);
        } catch (err) {
            toast.error(apiMessage(err)?.message || 'Could not unblock it');
        }
    };

    return (
        <div className="max-w-5xl">
            <PageHeader
                title="Block list"
                subtitle="Phone numbers and IP addresses that cannot order on the website. They are asked to call you instead."
            />

            <Card title="Block a phone or IP" className="mb-6">
                <form onSubmit={onAdd} className="grid gap-4 sm:grid-cols-[140px_1fr_1fr_auto] sm:items-end">
                    <Field label="Type">
                        <select className={INPUT} value={kind} onChange={(e) => setKind(e.target.value as 'phone' | 'ip')}>
                            <option value="phone">Phone</option>
                            <option value="ip">IP address</option>
                        </select>
                    </Field>
                    <Field label={kind === 'phone' ? 'Phone number' : 'IP address'}>
                        <input className={INPUT} value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off"
                            placeholder={kind === 'phone' ? '01XXXXXXXXX' : 'e.g. 103.25.10.4'} />
                    </Field>
                    <Field label="Reason (optional)">
                        <input className={INPUT} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300}
                            placeholder="e.g. fake orders, refused 3 parcels" />
                    </Field>
                    <Btn variant="danger" type="submit" icon={<LuBan size={15} />} disabled={adding || !value.trim()}>
                        {adding ? 'Blocking…' : 'Block'}
                    </Btn>
                </form>
                <p className="mt-3 text-xs text-gray-500">
                    Many people on mobile data share one IP address, so blocking an IP can stop other customers too.
                    Blocking the phone number is usually enough. You can also block straight from an order&apos;s page.
                </p>
            </Card>

            <FilterBar>
                <SearchInput value={search} onChange={setSearch} placeholder="Search number, IP or reason…" />
                <SelectPill ariaLabel="Type" className="sm:w-40" value={filter} onChange={setFilter}
                    options={[{ value: 'all', label: 'Phones and IPs' }, { value: 'phone', label: 'Phones' }, { value: 'ip', label: 'IP addresses' }]} />
            </FilterBar>

            <TableCard footer={null}>
                <table className="w-full">
                    <thead>
                        <tr>
                            <th className={TH}>Blocked</th>
                            <th className={TH}>Reason</th>
                            <th className={TH}>By</th>
                            <th className={TH}>When</th>
                            <th className={`${TH} w-16`} />
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? <SkeletonRows cols={5} /> : rows.length === 0 ? (
                            <EmptyRow colSpan={5}>Nobody is blocked.</EmptyRow>
                        ) : rows.map((b) => (
                            <tr key={b._id} className={TR}>
                                <td className={TD}>
                                    <span className="font-mono text-gray-900">{b.value}</span>
                                    <Badge tone={b.kind === 'phone' ? 'blue' : 'purple'} className="ml-2">{b.kind === 'phone' ? 'Phone' : 'IP'}</Badge>
                                </td>
                                <td className={`${TD} text-gray-600`}>
                                    {b.reason || '—'}
                                    {b.orderId && <span className="block text-xs text-gray-400">from order {b.orderId}</span>}
                                </td>
                                <td className={`${TD} text-gray-500`}>{b.createdByName || '—'}</td>
                                <td className={`${TD} whitespace-nowrap text-gray-500`}>{fmtDateTime(b.createdAt)}</td>
                                <td className={`${TD} text-right`}>
                                    <button type="button" aria-label={`Unblock ${b.value}`} title="Unblock" onClick={() => onRemove(b._id, b.value)}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-red-50 hover:text-red-600">
                                        <LuTrash2 size={15} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </TableCard>
            <p className="mt-3 text-xs text-gray-400">
                Looking for repeat returners instead? See <Link href="/dashboard/admin/fraud-check" className="underline">Fraud check</Link>.
            </p>
        </div>
    );
}
