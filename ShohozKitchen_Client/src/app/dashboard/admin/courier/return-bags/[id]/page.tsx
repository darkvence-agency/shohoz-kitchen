"use client";

/**
 * One return bag: scan its parcels in. A handheld barcode / QR scanner types the code and
 * presses Enter, so the box below takes scans one after another without a click. Scans
 * that arrive while one is still being saved wait their turn, so a fast scanner never
 * loses a parcel. Each result beeps — high for done, low for a problem.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useSelector } from 'react-redux';
import { toast } from 'react-hot-toast';
import { LuScanBarcode, LuCircleCheck, LuCircleX, LuLock, LuLockOpen, LuPrinter, LuTriangleAlert } from 'react-icons/lu';
import { RootState } from '@/redux/store';
import {
    useGetReturnBagQuery, useScanReturnParcelMutation, useCloseReturnBagMutation, useReopenReturnBagMutation,
    type IReturnBag,
} from '@/redux/api/returnBagApi';
import { getStatusConfig } from '@/lib/orderStatus';
import { PageHeader, Btn, Badge, TableCard, TH, TD, TR, EmptyRow, SkeletonRows, taka, fmtDateTime, cx } from '@/components/admin/ui';

type ScanResult = { key: number; code: string; ok: boolean; title: string; detail: string; warning?: string };

/** A short beep: high for a parcel taken in, low for a problem. Silent where audio is blocked. */
function beep(ok: boolean) {
    try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = ok ? 1200 : 300;
        gain.gain.value = 0.15;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + (ok ? 0.12 : 0.35));
        osc.onended = () => ctx.close();
    } catch {
        // no sound — the coloured banner still shows the result
    }
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

/** The bag's parcel list on a printable page, to keep with the bag. */
function printBag(bag: IReturnBag) {
    const w = window.open('', '_blank');
    if (!w) { toast.error('Allow pop-ups to print'); return; }
    const total = bag.items.reduce((s, it) => s + (it.total || 0), 0);
    const rows = bag.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.orderId)}</td><td>${esc(it.consignmentId || it.trackingNumber)}</td><td>${esc(it.customerName)}<br><small>${esc(it.phone)}</small></td><td>${esc(it.items)}</td><td style="text-align:right">${esc(it.total)}</td></tr>`).join('');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(bag.bagNo)}</title>
<style>body{font-family:system-ui,sans-serif;font-size:12px;margin:24px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:5px;text-align:left;vertical-align:top}h1{font-size:18px;margin:0 0 4px}</style></head>
<body><h1>Return bag ${esc(bag.bagNo)}</h1><p>Opened ${esc(new Date(bag.createdAt).toLocaleString())}${bag.createdByName ? ` by ${esc(bag.createdByName)}` : ''} · ${bag.items.length} parcels · order value ${esc(total)}</p>
<table><thead><tr><th>#</th><th>Order</th><th>Consignment</th><th>Customer</th><th>Items</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
<script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
}

export default function ReturnBagPage() {
    const { id } = useParams<{ id: string }>();
    const role = useSelector((s: RootState) => s.auth.user?.role);
    const isAdmin = role === 'admin' || role === 'superadmin';
    const { data, isLoading } = useGetReturnBagQuery(id);
    const [scanParcel] = useScanReturnParcelMutation();
    const [closeBag, { isLoading: isClosing }] = useCloseReturnBagMutation();
    const [reopenBag, { isLoading: isReopening }] = useReopenReturnBagMutation();

    const bag = data?.data;
    const isOpen = bag?.status === 'open';
    const [code, setCode] = useState('');
    const [results, setResults] = useState<ScanResult[]>([]);
    const [pending, setPending] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const queue = useRef<string[]>([]);
    const running = useRef(false);
    const seq = useRef(0);

    const focusInput = useCallback(() => inputRef.current?.focus(), []);
    useEffect(() => { if (isOpen) focusInput(); }, [isOpen, focusInput]);

    // Work through the waiting scans one at a time.
    const drain = useCallback(async () => {
        if (running.current) return;
        running.current = true;
        while (queue.current.length) {
            const next = queue.current.shift() as string;
            setPending(queue.current.length + 1);
            try {
                const res = await scanParcel({ id, code: next }).unwrap();
                const it = res.data?.item;
                const status = it?.prevStatus ? getStatusConfig(it.prevStatus).label.toLowerCase() : '';
                setResults((r) => [{
                    key: ++seq.current, code: next, ok: true,
                    title: `${it?.orderId || next} — returned`,
                    detail: [it?.customerName, it?.total != null ? taka(it.total) : '', it?.restocked ? 'stock put back' : `was ${status}, stock already back`].filter(Boolean).join(' · '),
                    warning: res.data?.warning || '',
                }, ...r].slice(0, 30));
                beep(true);
            } catch (e: unknown) {
                const msg = (e as { data?: { message?: string } })?.data?.message || 'Could not take this parcel in';
                setResults((r) => [{ key: ++seq.current, code: next, ok: false, title: next, detail: msg }, ...r].slice(0, 30));
                beep(false);
            }
        }
        setPending(0);
        running.current = false;
        focusInput();
    }, [id, scanParcel, focusInput]);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const text = code.trim();
        setCode('');
        if (!text) return;
        queue.current.push(text);
        drain();
    };

    const handleClose = async () => {
        if (!bag) return;
        if (!window.confirm(`Close ${bag.bagNo} with ${bag.items.length} parcel${bag.items.length === 1 ? '' : 's'}? No more parcels can be scanned into it.`)) return;
        try {
            await closeBag(bag._id).unwrap();
            toast.success(`${bag.bagNo} closed`);
        } catch (e: unknown) {
            toast.error((e as { data?: { message?: string } })?.data?.message || 'Could not close the bag');
        }
    };

    const handleReopen = async () => {
        if (!bag) return;
        try {
            await reopenBag(bag._id).unwrap();
            toast.success(`${bag.bagNo} reopened`);
        } catch (e: unknown) {
            toast.error((e as { data?: { message?: string } })?.data?.message || 'Could not reopen the bag');
        }
    };

    if (!isLoading && !bag) {
        return <div className="p-8 text-center text-gray-500">Bag not found. <Link href="/dashboard/admin/courier/return-bags" className="underline">All bags</Link></div>;
    }

    const items = bag?.items || [];
    const totalValue = items.reduce((s, it) => s + (it.total || 0), 0);
    const last = results[0];

    return (
        <div>
            <PageHeader
                title={<span className="inline-flex items-center gap-3">{bag?.bagNo || 'Return bag'} {bag && (isOpen ? <Badge tone="amber">Open</Badge> : <Badge tone="green">Closed</Badge>)}</span>}
                subtitle={bag ? `${items.length} parcel${items.length === 1 ? '' : 's'} · order value ${taka(totalValue)} · opened ${fmtDateTime(bag.createdAt)}${bag.createdByName ? ` by ${bag.createdByName}` : ''}` : ''}
                back={{ href: '/dashboard/admin/courier/return-bags', label: 'All return bags' }}
                actions={bag && <>
                    <Btn icon={<LuPrinter size={15} />} onClick={() => printBag(bag)} disabled={!items.length}>Print list</Btn>
                    {isOpen
                        ? <Btn variant="primary" icon={<LuLock size={15} />} onClick={handleClose} disabled={isClosing || pending > 0}>Close bag</Btn>
                        : isAdmin && <Btn icon={<LuLockOpen size={15} />} onClick={handleReopen} disabled={isReopening}>Reopen</Btn>}
                </>}
            />

            {isOpen && (
                <form onSubmit={submit} className="mb-4 rounded-2xl border border-gray-200 bg-white p-4">
                    <label htmlFor="scan" className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-800">
                        <LuScanBarcode size={18} className="text-[var(--color-primary)]" />
                        Scan a parcel — or type its consignment ID, tracking code or order number and press Enter
                    </label>
                    <input
                        id="scan"
                        ref={inputRef}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="Waiting for a scan…"
                        className="h-14 w-full rounded-xl border-2 border-[var(--color-primary-border)] bg-white px-4 font-mono text-lg text-gray-900 outline-none focus:border-[var(--color-primary)]"
                    />
                    {pending > 0 && <p className="mt-2 text-xs text-gray-500">Saving… {pending > 1 ? `${pending} scans waiting` : ''}</p>}
                </form>
            )}

            {last && (
                <div role="status" className={cx('mb-4 flex items-start gap-3 rounded-2xl px-4 py-3', last.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800')}>
                    {last.ok ? <LuCircleCheck size={28} className="shrink-0" /> : <LuCircleX size={28} className="shrink-0" />}
                    <div className="min-w-0">
                        <p className="text-lg font-semibold">{last.title}</p>
                        <p className="text-sm">{last.detail}</p>
                        {last.warning && <p className="mt-1 flex items-center gap-1.5 text-sm text-amber-700"><LuTriangleAlert size={14} /> {last.warning}</p>}
                    </div>
                </div>
            )}

            {results.length > 1 && (
                <details className="mb-4 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm">
                    <summary className="cursor-pointer text-gray-700">Earlier scans this session ({results.length - 1})</summary>
                    <ul className="mt-2 space-y-1">
                        {results.slice(1).map((r) => (
                            <li key={r.key} className={r.ok ? 'text-emerald-700' : 'text-red-700'}>
                                {r.ok ? '✓' : '✗'} <span className="font-medium">{r.title}</span> — {r.detail}
                            </li>
                        ))}
                    </ul>
                </details>
            )}

            <TableCard>
                <table className="w-full">
                    <thead>
                        <tr>
                            <th className={`${TH} w-10`}>#</th>
                            <th className={TH}>Order</th>
                            <th className={TH}>Customer</th>
                            <th className={TH}>Items</th>
                            <th className={`${TH} text-right`}>Total</th>
                            <th className={TH}>Was</th>
                            <th className={TH}>Scanned</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? <SkeletonRows cols={7} /> : items.length === 0 ? (
                            <EmptyRow colSpan={7}>No parcels in this bag yet.</EmptyRow>
                        ) : [...items].reverse().map((it, i) => (
                            <tr key={it._id} className={TR}>
                                <td className={`${TD} text-gray-400`}>{items.length - i}</td>
                                <td className={TD}>
                                    <Link href={`/dashboard/admin/orders/${it.order}`} className="font-semibold text-gray-900 hover:text-[var(--color-primary)]">{it.orderId}</Link>
                                    <p className="mt-0.5 text-xs text-gray-400">{it.consignmentId || it.trackingNumber || 'Not booked'}</p>
                                </td>
                                <td className={TD}>
                                    <p className="max-w-[180px] truncate text-gray-900">{it.customerName}</p>
                                    <p className="mt-0.5 text-xs text-gray-400">{it.phone}</p>
                                </td>
                                <td className={`${TD} max-w-[260px] text-xs text-gray-600`}>{it.items}</td>
                                <td className={`${TD} whitespace-nowrap text-right`}>{taka(it.total)}</td>
                                <td className={TD}>
                                    <span className="text-xs text-gray-600">{getStatusConfig(it.prevStatus).label}</span>
                                    {!it.restocked && <span className="block text-[11px] text-gray-400">stock was already back</span>}
                                </td>
                                <td className={`${TD} whitespace-nowrap text-gray-500`}>
                                    {fmtDateTime(it.scannedAt)}
                                    {it.scannedByName && <span className="block text-xs text-gray-400">{it.scannedByName}</span>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </TableCard>
        </div>
    );
}
