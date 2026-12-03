"use client";

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
    useGetShippingSettingsQuery,
    useUpdateShippingSettingsMutation,
    type ShippingSettings,
} from '@/redux/api/shippingApi';
import { Btn, Card, Field, Toggle, taka } from '@/components/admin/ui';
import { CardSkeleton, Note, SaveRow, UnitInput } from './parts';
import { apiError, bpsToPercentText, parseMoney, parsePercentToBps } from './helpers';

const DEFAULT_COD_BPS = 100; // mirrors DEFAULT_COD_CHARGE_BPS on the server (1%)
const EXAMPLE_PARCEL = 1000; // ৳ collected, for the worked example under the rate

/**
 * Settings → Business: the courier COD charge, the customer delivery charge and the
 * double-order block. All three cards read and write the shipping-settings singleton. This is the only place
 * the delivery charges are set — there is no separate Shipping page any more.
 */
export default function BusinessSettings() {
    const { data: settings, isLoading, isFetching, isError, refetch } = useGetShippingSettingsQuery();

    if (isLoading) {
        return (
            <div className="grid items-start gap-5 lg:grid-cols-2">
                <CardSkeleton lines={2} />
                <CardSkeleton lines={3} />
            </div>
        );
    }
    if (isError || !settings) {
        return (
            <Card title="Couldn't load business settings" description="The delivery and COD charges could not be fetched from the server.">
                <Btn onClick={() => refetch()}>Try again</Btn>
            </Card>
        );
    }

    const codBps = settings.codChargeBps ?? DEFAULT_COD_BPS;
    // Each card is keyed on the server values it edits: when fresh values arrive
    // (after its own save, or a save from another tab) it resets its
    // draft, while unsaved edits in the other card are left alone.
    const deliveryKey = [
        settings.defaultInsideDhakaRate, settings.defaultOutsideDhakaRate,
        settings.freeShippingThreshold, settings.freeShippingByThresholdEnabled,
    ].join('|');
    const doubleOrderKey = [
        settings.doubleOrderBlockEnabled, settings.doubleOrderWindowHours, settings.doubleOrderSameProductOnly,
    ].join('|');

    return (
        <div className="grid items-start gap-5 lg:grid-cols-2">
            <CodChargeCard key={`cod-${codBps}`} savedBps={codBps} insideRate={settings.defaultInsideDhakaRate} syncing={isFetching} />
            <DeliveryChargeCard key={deliveryKey} settings={settings} syncing={isFetching} />
            <DoubleOrderCard key={doubleOrderKey} settings={settings} syncing={isFetching} />
        </div>
    );
}

/* ─── Double-order block ──────────────────────────────────── */

type DoubleOrderDraft = { on?: boolean; hours?: string; sameProduct?: boolean };

function DoubleOrderCard({ settings, syncing }: { settings: ShippingSettings; syncing: boolean }) {
    const [save, { isLoading: saving }] = useUpdateShippingSettingsMutation();
    const [draft, setDraft] = useState<DoubleOrderDraft>({});

    const savedOn = settings.doubleOrderBlockEnabled === true;
    const savedHours = settings.doubleOrderWindowHours ?? 24;
    const savedSame = settings.doubleOrderSameProductOnly !== false;

    const on = draft.on ?? savedOn;
    const hoursText = draft.hours ?? String(savedHours);
    const sameProduct = draft.sameProduct ?? savedSame;

    const hoursNum = Number(hoursText.trim());
    const hoursError = !hoursText.trim() ? 'Required'
        : !Number.isInteger(hoursNum) ? 'Enter whole hours'
        : hoursNum < 1 || hoursNum > 720 ? 'Between 1 and 720 hours (30 days)'
        : undefined;

    // Only send what changed, as the other cards do.
    const patch: Partial<ShippingSettings> = {};
    if (on !== savedOn) patch.doubleOrderBlockEnabled = on;
    if (!hoursError && hoursNum !== savedHours) patch.doubleOrderWindowHours = hoursNum;
    if (sameProduct !== savedSame) patch.doubleOrderSameProductOnly = sameProduct;

    const changed = Object.keys(patch).length > 0;
    const dirty = Object.keys(draft).length > 0 && (changed || !!hoursError);

    const onSave = async () => {
        try {
            await save(patch).unwrap();
            toast.success(on ? 'Double-order block saved' : 'Double-order block is off');
        } catch (err) {
            toast.error(apiError(err, 'Could not save the double-order block'));
        }
    };

    return (
        <Card
            title="Double-order block"
            description="Stops the same customer from placing the same order twice by mistake."
        >
            <Toggle
                label={<span className="font-medium text-gray-800">Block repeat orders from the same phone</span>}
                checked={on}
                onChange={(v) => setDraft((d) => ({ ...d, on: v }))}
            />
            <Field
                className="mt-3"
                label="Within the last"
                error={hoursError}
                hint={on ? undefined : 'Off: every order goes through.'}
            >
                <UnitInput unit="hours" unitSide="right" aria-label="Hours" className="sm:w-1/2" inputMode="numeric"
                    value={hoursText} disabled={!on} invalid={!!hoursError}
                    onChange={(v) => setDraft((d) => ({ ...d, hours: v }))} />
            </Field>
            <div className="mt-3">
                <Toggle
                    label="Only when it is the same product"
                    checked={sameProduct}
                    onChange={(v) => setDraft((d) => ({ ...d, sameProduct: v }))}
                />
            </div>
            <Note className="mt-3">
                {sameProduct
                    ? 'The same phone can still order a different product. '
                    : 'The same phone cannot place any second order in this time. '}
                Cancelled and returned orders do not count, and orders you create from the dashboard are never blocked.
                The customer is asked to call you instead.
            </Note>

            <SaveRow
                canSave={changed && !(on && hoursError) && !syncing}
                dirty={dirty}
                saving={saving}
                onSave={onSave}
                onDiscard={() => setDraft({})}
            />
        </Card>
    );
}

/* ─── Courier COD handling charge ─────────────────────────── */

function CodChargeCard({ savedBps, insideRate, syncing }: { savedBps: number; insideRate: number; syncing: boolean }) {
    const [save, { isLoading: saving }] = useUpdateShippingSettingsMutation();
    const [draft, setDraft] = useState<string | null>(null);

    const text = draft ?? bpsToPercentText(savedBps);
    const parsed = parsePercentToBps(text);
    const bps = parsed.value;
    const changed = bps !== undefined && bps !== savedBps;
    const dirty = draft !== null && (changed || !!parsed.error);

    // Worked example: what the courier keeps on a typical Inside-Dhaka COD parcel.
    const exampleBps = bps ?? savedBps;
    const exampleDelivery = Math.min(insideRate || 0, EXAMPLE_PARCEL);
    const exampleCharge = ((EXAMPLE_PARCEL - exampleDelivery) * exampleBps) / 10000;

    const onSave = async () => {
        if (bps === undefined) return;
        try {
            await save({ codChargeBps: bps }).unwrap();
            toast.success(`COD charge set to ${bpsToPercentText(bps)}%`);
        } catch (err) {
            toast.error(apiError(err, 'Could not save the COD charge'));
        }
    };

    return (
        <Card
            title="Courier COD handling charge"
            description="What Steadfast keeps for collecting cash on delivery, applied to a parcel's collected amount minus its delivery charge."
        >
            <Field label="Rate (%)" error={parsed.error}>
                <div className="flex flex-wrap items-center gap-3">
                    <UnitInput
                        unit="%"
                        unitSide="right"
                        className="w-32"
                        value={text}
                        invalid={!!parsed.error}
                        onChange={setDraft}
                        aria-label="COD charge rate in percent"
                    />
                    {bps !== undefined && (
                        <span className="text-sm text-gray-500">
                            = {bps.toLocaleString('en-IN')} basis {bps === 1 ? 'point' : 'points'}
                        </span>
                    )}
                </div>
            </Field>

            {bps !== undefined && (
                <p className="mt-3 text-xs text-gray-500">
                    Example: on a {taka(EXAMPLE_PARCEL)} COD parcel with a {taka(exampleDelivery)} delivery charge,
                    the courier keeps <span className="font-medium text-gray-700">{taka(exampleCharge, 2)}</span>.
                </p>
            )}

            <Note className="mt-4">
                Applies to parcels booked with the courier from now on. Parcels already booked keep the rate they
                were booked at, so their payouts don&apos;t change.
            </Note>

            <SaveRow
                canSave={changed && !syncing}
                dirty={dirty}
                saving={saving}
                onSave={onSave}
                onDiscard={() => setDraft(null)}
                note={changed ? `Currently ${bpsToPercentText(savedBps)}%` : undefined}
            />
        </Card>
    );
}

/* ─── Delivery charge ─────────────────────────────────────── */

type DeliveryDraft = { charge?: string; threshold?: string; thresholdOn?: boolean };

function DeliveryChargeCard({ settings, syncing }: { settings: ShippingSettings; syncing: boolean }) {
    const [save, { isLoading: saving }] = useUpdateShippingSettingsMutation();
    const [draft, setDraft] = useState<DeliveryDraft>({});

    const chargeText = draft.charge ?? String(settings.defaultInsideDhakaRate ?? 0);
    const thresholdText = draft.threshold ?? String(settings.freeShippingThreshold ?? 0);
    const thresholdOn = draft.thresholdOn ?? settings.freeShippingByThresholdEnabled;

    const charge = parseMoney(chargeText);
    const threshold = parseMoney(thresholdText);
    const thresholdError = threshold.error
        ?? (thresholdOn && threshold.value === 0 ? 'Enter an amount above ৳0, or turn free delivery off' : undefined);

    // Only send what changed, so a save here never overwrites a value someone
    // else just saved from another tab. One flat charge → defaultInsideDhakaRate.
    const patch: Partial<ShippingSettings> = {};
    if (charge.value !== undefined && charge.value !== settings.defaultInsideDhakaRate) patch.defaultInsideDhakaRate = charge.value;
    if (threshold.value !== undefined && threshold.value !== settings.freeShippingThreshold) patch.freeShippingThreshold = threshold.value;
    if (thresholdOn !== settings.freeShippingByThresholdEnabled) patch.freeShippingByThresholdEnabled = thresholdOn;

    const hasError = !!(charge.error || thresholdError);
    const changed = Object.keys(patch).length > 0;
    const dirty = Object.keys(draft).length > 0 && (changed || hasError);

    const onSave = async () => {
        try {
            await save(patch).unwrap();
            toast.success('Delivery charge saved');
        } catch (err) {
            toast.error(apiError(err, 'Could not save the delivery charge'));
        }
    };

    return (
        <Card
            title="Delivery charge"
            description={settings.freeShippingByThresholdEnabled && settings.freeShippingThreshold > 0
                ? `A single flat charge every order pays for delivery. Orders at or above the free delivery amount pay ${taka(0)}.`
                : 'A single flat charge every order pays for delivery.'}
        >
            <Field
                label="Delivery charge"
                error={charge.error}
                hint="Charged on every order unless a free-delivery rule applies."
            >
                <UnitInput unit="৳" aria-label="Delivery charge" className="sm:w-1/2" value={chargeText} invalid={!!charge.error}
                    onChange={(v) => setDraft((d) => ({ ...d, charge: v }))} />
            </Field>

            <div className="mt-5 border-t border-gray-100 pt-4">
                <Toggle
                    label={<span className="font-medium text-gray-800">Free delivery over a set order value</span>}
                    checked={thresholdOn}
                    onChange={(v) => setDraft((d) => ({ ...d, thresholdOn: v }))}
                />
                <Field
                    className="mt-3"
                    label="Free delivery over"
                    error={thresholdOn ? thresholdError : threshold.error}
                    hint={thresholdOn
                        ? (threshold.value ? `Orders of ${taka(threshold.value)} or more pay ${taka(0)}.` : undefined)
                        : 'Off: orders pay the delivery charge unless another free-delivery rule applies (coupon, product or item count).'}
                >
                    <UnitInput unit="৳" aria-label="Free delivery threshold" className="sm:w-1/2" value={thresholdText} disabled={!thresholdOn}
                        invalid={!!(thresholdOn ? thresholdError : threshold.error)}
                        onChange={(v) => setDraft((d) => ({ ...d, threshold: v }))} />
                </Field>
            </div>

            <SaveRow
                canSave={changed && !hasError && !syncing}
                dirty={dirty}
                saving={saving}
                onSave={onSave}
                onDiscard={() => setDraft({})}
            />
        </Card>
    );
}
