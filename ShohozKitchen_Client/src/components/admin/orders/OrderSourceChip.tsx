import React from 'react';
import { LuGlobe, LuUserRound } from 'react-icons/lu';

type Staff = { firstName?: string; lastName?: string } | string | null | undefined;

type SourceInfo = { source?: string; createdBy?: Staff; landingPage?: string };

/**
 * "Website", "Landing · <page>" or "Admin · <who took it>". Orders from before `source`
 * existed count as Website.
 */
export function orderSourceLabel(order: SourceInfo): string {
    if (order.source !== 'admin') return order.landingPage ? `Landing · ${order.landingPage}` : 'Website';
    const by = order.createdBy && typeof order.createdBy === 'object'
        ? [order.createdBy.firstName, order.createdBy.lastName].filter((s) => s && s !== '.').join(' ')
        : '';
    return by ? `Admin · ${by}` : 'Admin';
}

/** Where an order came from: the customer on the website, or staff in the dashboard. */
export default function OrderSourceChip({ order, className = '' }: { order: SourceInfo; className?: string }) {
    const admin = order.source === 'admin';
    return (
        <span
            title={admin ? 'Created by staff in the dashboard' : order.landingPage ? `Ordered on the landing page /lp/${order.landingPage}` : 'Placed by the customer on the website'}
            className={`inline-flex max-w-[180px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                admin ? 'bg-violet-50 text-violet-700 ring-violet-200' : 'bg-sky-50 text-sky-700 ring-sky-200'
            } ${className}`}
        >
            {admin ? <LuUserRound size={11} className="shrink-0" /> : <LuGlobe size={11} className="shrink-0" />}
            <span className="truncate">{orderSourceLabel(order)}</span>
        </span>
    );
}
