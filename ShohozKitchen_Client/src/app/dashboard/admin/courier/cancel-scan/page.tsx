"use client";

/**
 * Cancel by scan (POS). A parcel was packed but the customer called to cancel: scan its
 * label (or type the order number), check the order shown, and confirm. Only orders that
 * have not gone to the courier; a booked parcel comes back through Return bag entry.
 */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { LuScanLine, LuCircleCheck, LuCircleX, LuTriangleAlert } from 'react-icons/lu';
import { useCancelByScanMutation, useLookupCancelScanMutation, type ICancelLookup } from '@/redux/api/returnBagApi';
import { getStatusConfig } from '@/lib/orderStatus';
import { PageHeader, Btn, taka, cx } from '@/components/admin/ui';

type Done = { ok: boolean; text: string };

/** The API's own message for a refused lookup or cancel. */
const apiMessage = (err: unknown) => (err as { data?: { message?: string } })?.data?.message;

export default function CancelScanPage() {
    const inputRef = useRef<HTMLInputElement>(null);
    const [code, setCode] = useState('');
    const [found, setFound] = useState<ICancelLookup | null>(null);
    const [done, setDone] = useState<Done | null>(null);
    const [lookup, { isLoading: looking }] = useLookupCancelScanMutation();
    const [cancel, { isLoading: cancelling }] = useCancelByScanMutation();

    useEffect(() => { inputRef.current?.focus(); }, [found, done]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const c = code.trim();
        if (!c || looking) return;
        setDone(null);
        setFound(null);
        try {
            const res = await lookup(c).unwrap();
            setFound(res.data || null);
        } catch (err) {
            setDone({ ok: false, text: apiMessage(err) || 'Could not look that code up' });
        }
        setCode('');
    };

    const confirmCancel = async () => {
        if (!found) return;
        try {
            const res = await cancel(found._id).unwrap();
            setDone({ ok: true, text: `${found.orderId} cancelled. Its items are back in stock.` });
            toast.success(res.message || `${found.orderId} cancelled`);
            setFound(null);
        } catch (err) {
            setDone({ ok: false, text: apiMessage(err) || 'Could not cancel this order' });
        }
    };

    return (
        <div className="max-w-3xl">
            <PageHeader
                title="Cancel by scan"
                subtitle="Scan a packed parcel the customer cancelled. It is cancelled only after you confirm, and its items go back into stock."
            />

            <form onSubmit={submit} className="mb-4 rounded-2xl border border-gray-200 bg-white p-4">
                <label htmlFor="cancel-scan" className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-800">
                    <LuScanLine size={18} className="text-[var(--color-primary)]" />
                    Scan the parcel label — or type the order number and press Enter
                </label>
                <input
                    id="cancel-scan"
                    ref={inputRef}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={looking ? 'Looking it up…' : 'Waiting for a scan…'}
                    className="h-14 w-full rounded-xl border-2 border-[var(--color-primary-border)] bg-white px-4 font-mono text-lg text-gray-900 outline-none focus:border-[var(--color-primary)]"
                />
            </form>

            {done && (
                <div role="status" className={cx('mb-4 flex items-start gap-3 rounded-2xl px-4 py-3', done.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800')}>
                    {done.ok ? <LuCircleCheck size={26} className="shrink-0" /> : <LuCircleX size={26} className="shrink-0" />}
                    <p className="text-sm font-medium">{done.text}</p>
                </div>
            )}

            {found && (
                <div className="rounded-2xl border border-gray-200 bg-white p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <Link href={`/dashboard/admin/orders/${found._id}`} className="text-xl font-bold text-gray-900 hover:text-[var(--color-primary)]">{found.orderId}</Link>
                        <span className="text-sm text-gray-500">{getStatusConfig(found.status).label} · {taka(found.total)}</span>
                    </div>
                    <p className="mt-1 text-sm text-gray-700">{found.customer} · {found.phone}</p>
                    <ul className="mt-3 space-y-1 text-sm text-gray-600">
                        {found.items.map((it, i) => <li key={i}>{it.quantity} × {it.name}</li>)}
                    </ul>

                    {found.cancellable ? (
                        <div className="mt-5 flex flex-wrap items-center gap-2">
                            <Btn variant="danger" disabled={cancelling} onClick={confirmCancel}>
                                {cancelling ? 'Cancelling…' : `Cancel ${found.orderId}`}
                            </Btn>
                            <Btn variant="ghost" onClick={() => setFound(null)}>Not this one</Btn>
                        </div>
                    ) : (
                        <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                            <LuTriangleAlert size={18} className="mt-0.5 shrink-0" />
                            <p>{found.reason}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
