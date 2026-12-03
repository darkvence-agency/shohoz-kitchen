import mongoose, { Schema } from 'mongoose';
import config from '../../config';
import { open, seal } from '../../utils/secretBox';

// ── Steadfast API keys, set from Settings → Courier ──────────────────
// One document. Keys typed in the dashboard win; with none saved, the server's
// STEADFAST_API_KEY / STEADFAST_SECRET_KEY apply as before. Stored sealed (see
// utils/secretBox) and never sent back to the browser, only their last 4 characters.

interface ICourierCredentials {
    _key: string;
    apiKey: string;      // sealed
    secretKey: string;   // sealed
    updatedBy?: mongoose.Types.ObjectId | null;
}

const courierCredentialsSchema = new Schema<ICourierCredentials>({
    _key: { type: String, default: 'steadfast', unique: true },
    apiKey: { type: String, default: '' },
    secretKey: { type: String, default: '' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

export const CourierCredentials = mongoose.model<ICourierCredentials>('CourierCredentials', courierCredentialsSchema);

export type CredentialSource = 'dashboard' | 'server' | 'none';
export interface SteadfastCredentials { apiKey: string; secretKey: string; source: CredentialSource }

// Every Steadfast call reads the keys; a short cache keeps that off the database.
const CACHE_MS = 15_000;
let cached: { at: number; value: SteadfastCredentials } | null = null;

export function forgetCachedCredentials(): void {
    cached = null;
}

/** The keys to use now: the dashboard's, else the server's, else none. */
export async function getSteadfastCredentials(): Promise<SteadfastCredentials> {
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
    let value: SteadfastCredentials;
    const doc: any = await CourierCredentials.findOne({ _key: 'steadfast' }).lean();
    const apiKey = open(doc?.apiKey);
    const secretKey = open(doc?.secretKey);
    if (apiKey && secretKey) {
        value = { apiKey, secretKey, source: 'dashboard' };
    } else if (config.steadfast.api_key && config.steadfast.secret_key) {
        value = { apiKey: config.steadfast.api_key, secretKey: config.steadfast.secret_key, source: 'server' };
    } else {
        value = { apiKey: '', secretKey: '', source: 'none' };
    }
    cached = { at: Date.now(), value };
    return value;
}

/** What Settings shows: where the keys come from and their last 4 characters. */
export async function describeCredentials() {
    const creds = await getSteadfastCredentials();
    const doc: any = await CourierCredentials.findOne({ _key: 'steadfast' }).select('updatedAt').lean();
    const tail = (s: string) => (s ? `••••${s.slice(-4)}` : '');
    return {
        source: creds.source,
        apiKeyHint: tail(creds.apiKey),
        secretKeyHint: tail(creds.secretKey),
        updatedAt: creds.source === 'dashboard' ? doc?.updatedAt ?? null : null,
        // Whether clearing the dashboard keys would fall back to working server keys.
        serverKeysSet: Boolean(config.steadfast.api_key && config.steadfast.secret_key),
    };
}

export async function saveCredentials(apiKey: string, secretKey: string, actorId?: string): Promise<void> {
    await CourierCredentials.findOneAndUpdate(
        { _key: 'steadfast' },
        { $set: { apiKey: seal(apiKey), secretKey: seal(secretKey), updatedBy: actorId || null } },
        { upsert: true, setDefaultsOnInsert: true },
    );
    forgetCachedCredentials();
}

export async function clearCredentials(): Promise<void> {
    await CourierCredentials.deleteOne({ _key: 'steadfast' });
    forgetCachedCredentials();
}
