"use client";

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
    useClearCourierSettingsMutation,
    useGetCourierSettingsQuery,
    useSaveCourierSettingsMutation,
} from '@/redux/api/courierApi';
import { Btn, Card, Field, INPUT, taka } from '@/components/admin/ui';
import { CardSkeleton, Note, SaveRow } from './parts';
import { apiError } from './helpers';

const SOURCE_TEXT = {
    dashboard: { label: 'Connected', detail: 'Using the keys saved here.', tone: 'text-emerald-700 bg-emerald-50' },
    server: { label: 'Connected', detail: 'Using the keys set on the server.', tone: 'text-emerald-700 bg-emerald-50' },
    none: { label: 'Not connected', detail: 'Parcels cannot be sent to Steadfast until keys are added.', tone: 'text-red-700 bg-red-50' },
} as const;

/**
 * Settings → Courier (super admin): the Steadfast API key and secret key. Steadfast
 * checks new keys before they are saved; the saved keys are never shown again, only
 * their last 4 characters.
 */
export default function CourierSettings() {
    const { data, isLoading, isError, refetch } = useGetCourierSettingsQuery();
    const [save, { isLoading: saving }] = useSaveCourierSettingsMutation();
    const [clear, { isLoading: clearing }] = useClearCourierSettingsMutation();
    const [apiKey, setApiKey] = useState('');
    const [secretKey, setSecretKey] = useState('');

    if (isLoading) return <CardSkeleton lines={3} />;
    const s = data?.data;
    if (isError || !s) {
        return (
            <Card title="Couldn't load courier settings" description="The Steadfast connection could not be read from the server.">
                <Btn onClick={() => refetch()}>Try again</Btn>
            </Card>
        );
    }

    const status = SOURCE_TEXT[s.source];
    const a = apiKey.trim();
    const k = secretKey.trim();
    const error = (v: string) => (v && v.length < 8 ? 'Too short — copy it again from Steadfast' : /\s/.test(v) ? 'Cannot contain spaces' : undefined);
    const canSave = !!a && !!k && !error(a) && !error(k);

    const onSave = async () => {
        try {
            const res = await save({ apiKey: a, secretKey: k }).unwrap();
            setApiKey('');
            setSecretKey('');
            toast.success(`Steadfast keys saved. Balance: ${taka(res.data.balance)}`);
        } catch (err) {
            toast.error(apiError(err, 'Could not save the Steadfast keys'), { duration: 7000 });
        }
    };

    const onClear = async () => {
        const fallback = s.serverKeysSet ? 'The server’s own keys will be used instead.' : 'Steadfast will be disconnected until new keys are added.';
        if (!window.confirm(`Remove the keys saved here? ${fallback}`)) return;
        try {
            await clear().unwrap();
            toast.success('Saved keys removed');
        } catch (err) {
            toast.error(apiError(err, 'Could not remove the keys'));
        }
    };

    return (
        <Card
            title="Steadfast courier"
            description="The API key and secret key from your Steadfast merchant panel (API section)."
        >
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.tone}`}>{status.label}</span>
                <span className="text-gray-500">{status.detail}</span>
            </div>
            {s.source !== 'none' && (
                <p className="mt-2 text-xs text-gray-500">
                    API key <span className="font-mono">{s.apiKeyHint}</span> · Secret key <span className="font-mono">{s.secretKeyHint}</span>
                    {s.updatedAt && <> · saved {new Date(s.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</>}
                </p>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label={s.source === 'none' ? 'API key' : 'New API key'} error={error(a)}>
                    <input type="password" autoComplete="off" spellCheck={false} className={INPUT} value={apiKey}
                        placeholder="Paste the API key" onChange={(e) => setApiKey(e.target.value)} />
                </Field>
                <Field label={s.source === 'none' ? 'Secret key' : 'New secret key'} error={error(k)}>
                    <input type="password" autoComplete="off" spellCheck={false} className={INPUT} value={secretKey}
                        placeholder="Paste the secret key" onChange={(e) => setSecretKey(e.target.value)} />
                </Field>
            </div>

            <Note className="mt-4">
                Steadfast checks the keys before they are saved, so wrong keys never replace working ones.
                Each wrong try uses one of Steadfast’s login attempts, so paste the keys carefully.
            </Note>

            <SaveRow
                label={saving ? 'Checking…' : 'Check & save'}
                canSave={canSave && !clearing}
                dirty={!!(apiKey || secretKey)}
                saving={saving}
                onSave={onSave}
                onDiscard={() => { setApiKey(''); setSecretKey(''); }}
                note={s.source === 'dashboard' && (
                    <button type="button" className="text-red-600 underline-offset-2 hover:underline disabled:opacity-50" disabled={clearing || saving} onClick={onClear}>
                        {clearing ? 'Removing…' : 'Remove saved keys'}
                    </button>
                )}
            />
        </Card>
    );
}
