"use client";

import React, { useSyncExternalStore } from 'react';
import { useSelector } from 'react-redux';
import type { IconType } from 'react-icons';
import { LuBriefcase, LuTruck, LuCreditCard, LuStore, LuUserCog } from 'react-icons/lu';
import type { RootState } from '@/redux/store';
import { PageHeader, cx } from '@/components/admin/ui';
import BusinessSettings from './BusinessSettings';
import StoreSettings from './StoreSettings';
import AccountSettings from './AccountSettings';
import PaymentSettings from './PaymentSettings';
import CourierSettings from './CourierSettings';

type Tab = {
    id: string; label: string; icon: IconType; superadminOnly?: boolean;
    description?: string; body: React.ReactNode;
};

const TABS: Tab[] = [
    {
        id: 'business', label: 'Business', icon: LuBriefcase,
        description: 'Charges used on new orders and newly booked parcels, and the double-order block.',
        body: <BusinessSettings />,
    },
    {
        id: 'courier', label: 'Courier', icon: LuTruck, superadminOnly: true,
        description: 'Connect Steadfast to send parcels from the dashboard. Only the super admin can change this.',
        body: <CourierSettings />,
    },
    {
        id: 'payments', label: 'Payment methods', icon: LuCreditCard, superadminOnly: true,
        description: 'What customers can pay with at checkout. Only the super admin can change this.',
        body: <PaymentSettings />,
    },
    { id: 'store', label: 'Store', icon: LuStore, description: 'Your logo and store details.', body: <StoreSettings /> },
    { id: 'account', label: 'Account', icon: LuUserCog, body: <AccountSettings /> },
];

/* The open tab lives in the URL hash (#courier), so a reload or a shared link opens the same tab. */
const subscribeHash = (cb: () => void) => {
    window.addEventListener('hashchange', cb);
    return () => window.removeEventListener('hashchange', cb);
};
const readHash = () => window.location.hash.slice(1);
const serverHash = () => '';

function openTab(id: string) {
    window.history.replaceState(null, '', `#${id}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/**
 * Settings, one tab per area: Business (charges, double-order block), Courier and
 * Payment methods (super admin only), Store, Account. Every tab stays mounted and is
 * only hidden, so switching tabs never drops a half-typed change; each card still
 * saves on its own.
 */
export default function SettingsPage() {
    const isSuperadmin = useSelector((s: RootState) => s.auth.user?.role) === 'superadmin';
    const tabs = TABS.filter((t) => !t.superadminOnly || isSuperadmin);
    const hash = useSyncExternalStore(subscribeHash, readHash, serverHash);
    const active = tabs.find((t) => t.id === hash)?.id ?? tabs[0].id;

    const onKeyDown = (e: React.KeyboardEvent) => {
        const i = tabs.findIndex((t) => t.id === active);
        const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
        if (next === null) return;
        e.preventDefault();
        const tab = tabs[(next + tabs.length) % tabs.length];
        openTab(tab.id);
        document.getElementById(`tab-${tab.id}`)?.focus();
    };

    return (
        <div className="max-w-5xl">
            <PageHeader
                title="Settings"
                subtitle="Business numbers you can change without a deploy, plus your store's brand and your account."
            />

            <div role="tablist" aria-label="Settings" onKeyDown={onKeyDown}
                className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-gray-200 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {tabs.map(({ id, label, icon: Icon }) => {
                    const selected = id === active;
                    return (
                        <button key={id} id={`tab-${id}`} type="button" role="tab"
                            aria-selected={selected} aria-controls={`panel-${id}`} tabIndex={selected ? 0 : -1}
                            onClick={() => openTab(id)}
                            className={cx(
                                '-mb-px inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors',
                                selected
                                    ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800',
                            )}>
                            <Icon size={16} />
                            {label}
                        </button>
                    );
                })}
            </div>

            {tabs.map((t) => (
                <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
                    {t.description && <p className="mb-4 text-sm text-gray-500">{t.description}</p>}
                    {t.body}
                </div>
            ))}
        </div>
    );
}
