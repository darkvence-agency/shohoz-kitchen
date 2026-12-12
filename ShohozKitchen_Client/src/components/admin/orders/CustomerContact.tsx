import React from 'react';
import { FaWhatsapp } from 'react-icons/fa';
import { LuPhoneCall } from 'react-icons/lu';
import { telHref, whatsappHref } from '@/utils/contactLinks';

/** A phone number that opens the device's calling app (IP phone, Phone Link, dialer) when clicked. */
export function PhoneLink({ phone, className = '' }: { phone?: string; className?: string }) {
    const href = telHref(phone);
    if (!href) return <>{phone || ''}</>;
    return (
        <a href={href} title={`Call ${phone}`} className={`hover:text-[var(--color-primary)] hover:underline ${className}`}>{phone}</a>
    );
}

/** Call and WhatsApp buttons for a customer. Nothing when there is no usable number. */
export function ContactButtons({ phone, className = '' }: { phone?: string; className?: string }) {
    const call = telHref(phone);
    if (!call) return null;
    const btn = 'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition';
    return (
        <div className={`flex flex-wrap gap-2 ${className}`}>
            <a href={call} title={`Call ${phone}`} className={`${btn} border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100`}>
                <LuPhoneCall size={14} /> Call
            </a>
            <a href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer" title={`WhatsApp ${phone}`}
                className={`${btn} border-green-200 bg-green-50 text-green-700 hover:bg-green-100`}>
                <FaWhatsapp size={14} /> WhatsApp
            </a>
        </div>
    );
}
