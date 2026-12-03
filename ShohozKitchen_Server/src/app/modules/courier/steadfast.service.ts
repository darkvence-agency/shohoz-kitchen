import config from '../../config';
import AppError from '../../utils/AppError';
import { fetchWithTimeout } from '../../utils/fetchWithTimeout';
import { getSteadfastCredentials } from './courierCredentials';

// ── Steadfast Courier (Packzy) API wrapper ───────────────────────────
// Docs: https://docs.google.com/document/d/1Pn... (Steadfast merchant API / Packzy)
// Every request needs both `Api-Key` and `Secret-Key` headers. The keys are read per
// request (Settings → Courier, else the server's), so a change applies at once.

const { base_url } = config.steadfast;

type Keys = { apiKey: string; secretKey: string };

const keyHeaders = ({ apiKey, secretKey }: Keys) => ({
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Api-Key': apiKey,
    'Secret-Key': secretKey,
});

/** Headers with the keys in use now; a 503 when none are set anywhere. */
async function headers() {
    const creds = await getSteadfastCredentials();
    if (!creds.apiKey || !creds.secretKey) {
        throw new AppError(503, 'Steadfast courier is not connected. Add its API key and secret key under Settings → Courier.');
    }
    return keyHeaders(creds);
}

const AUTH_HINT = ' — check the API key and secret key under Settings → Courier, and that your Steadfast (Packzy) merchant account is approved for API orders.';

export interface CreateConsignmentInput {
    invoice: string;          // unique per parcel: order ID + package id tail (e.g. SK-0050-ab12c; older orders KM-0001-ab12c)
    recipientName: string;
    recipientPhone: string;   // 11-digit BD number
    recipientAddress: string;
    codAmount: number;        // 0 for prepaid; collectable amount for COD
    note?: string;
}

const SteadfastService = {
    // POST /create_order → { status, message, consignment: { consignment_id, tracking_code, status, ... } }
    async createConsignment(input: CreateConsignmentInput) {
        const res = await fetchWithTimeout(`${base_url}/create_order`, {
            method: 'POST',
            headers: await headers(),
            body: JSON.stringify({
                invoice: input.invoice,
                recipient_name: input.recipientName,
                recipient_phone: input.recipientPhone,
                recipient_address: input.recipientAddress,
                cod_amount: input.codAmount,
                note: input.note || '',
            }),
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok || !data?.consignment) {
            // Never forward Steadfast's own HTTP status to our client — a courier-side
            // 401/403 would otherwise make the browser think the admin's session expired
            // and log them out. Upstream failures are always a 502 Bad Gateway for us.
            const authHint = (res.status === 401 || res.status === 403) ? AUTH_HINT : '';
            throw new AppError(502, `Steadfast (HTTP ${res.status}): ${data?.message || 'failed to create the consignment.'}${authHint}`);
        }
        return data.consignment as {
            consignment_id: number | string;
            invoice: string;
            tracking_code: string;
            status: string;
            cod_amount: number;
        };
    },

    // GET /status_by_trackingcode/{code} → { status, delivery_status }
    async getStatusByTrackingCode(trackingCode: string) {
        const res = await fetchWithTimeout(`${base_url}/status_by_trackingcode/${encodeURIComponent(trackingCode)}`, {
            headers: await headers(),
        });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) throw new AppError(502, `Steadfast (HTTP ${res.status}): ${data?.message || 'failed to fetch status.'}`);
        return data as { status: number; delivery_status: string };
    },

    // GET /status_by_cid/{consignment_id}
    async getStatusByCid(cid: string) {
        const res = await fetchWithTimeout(`${base_url}/status_by_cid/${encodeURIComponent(cid)}`, { headers: await headers() });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) throw new AppError(502, `Steadfast (HTTP ${res.status}): ${data?.message || 'failed to fetch status.'}`);
        return data as { status: number; delivery_status: string };
    },

    // GET /status_by_invoice/{invoice} → { status, delivery_status }
    // Only asked after an earlier send did not finish (e.g. it timed out), to learn
    // whether Steadfast created the parcel anyway. Like the other status calls it
    // returns no consignment id or tracking code, so a hit can only stop a second
    // booking — it cannot adopt the first one. Anything but a clear status reads as
    // "not there"; a network failure throws, so the caller can refuse to guess.
    async findByInvoice(invoice: string): Promise<{ found: boolean; deliveryStatus: string }> {
        const res = await fetchWithTimeout(`${base_url}/status_by_invoice/${encodeURIComponent(invoice)}`, { headers: await headers() });
        const data: any = await res.json().catch(() => ({}));
        const deliveryStatus = typeof data?.delivery_status === 'string' ? data.delivery_status.trim() : '';
        const okStatus = data?.status === undefined || Number(data.status) === 200;
        return { found: res.ok && okStatus && deliveryStatus !== '', deliveryStatus };
    },

    // GET /get_balance → { status, current_balance }
    // `keys` checks keys that are not saved yet: Settings → Courier tries them first.
    async getBalance(keys?: Keys) {
        const res = await fetchWithTimeout(`${base_url}/get_balance`, { headers: keys ? keyHeaders(keys) : await headers() });
        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
            const authHint = (res.status === 401 || res.status === 403) ? AUTH_HINT : '';
            throw new AppError(502, `Steadfast (HTTP ${res.status}): ${data?.message || 'failed to fetch balance.'}${authHint}`);
        }
        return data as { status: number; current_balance: number };
    },

    // GET /payments/{payment_id} → one payment statement (with its consignments).
    // READ-ONLY. The exact response shape is not pinned down in Steadfast's docs, so
    // this returns the parsed JSON untouched and the caller maps it defensively
    // (see courierPayout.service → mapStatement).
    // Portal ids look like "SFC-31801786"; the API may want the bare number, so we
    // try each candidate spelling and stop at the first one Steadfast recognises.
    async getPayment(paymentId: string): Promise<{ id: string; data: any }> {
        const input = String(paymentId || '').trim();
        const digits = input.replace(/^SFC-?/i, '');
        const candidates = Array.from(new Set([digits, input].filter(Boolean)));

        let lastStatus = 0;
        let lastMessage = '';
        for (const id of candidates) {
            let res: Response;
            try {
                res = await fetchWithTimeout(`${base_url}/payments/${encodeURIComponent(id)}`, {
                    headers: await headers(),
                    signal: AbortSignal.timeout(20000),
                });
            } catch (e: any) {
                const timedOut = e?.name === 'TimeoutError' || e?.name === 'AbortError';
                throw new AppError(502, timedOut
                    ? 'Steadfast did not answer within 20 seconds. Try again in a minute.'
                    : `Could not reach Steadfast: ${e?.message || 'network error'}.`);
            }
            const data: any = await res.json().catch(() => null);
            // Steadfast sometimes answers HTTP 200 with its own status code in the body.
            const bodyStatus = typeof data?.status === 'number' ? data.status : 200;
            if (res.ok && data && bodyStatus < 400) return { id, data };

            lastStatus = res.ok ? bodyStatus : res.status;
            lastMessage = data?.message || data?.error || '';
            if (lastStatus !== 404) break;   // only "not found" is worth retrying with another spelling
        }

        if (lastStatus === 404) {
            throw new AppError(404, `Steadfast has no payment with id "${input}". Check the id on their portal and try again.`);
        }
        // Never forward Steadfast's own 401/403 — the browser would read it as our session expiring.
        const authHint = (lastStatus === 401 || lastStatus === 403)
            ? ' Check the API key and secret key under Settings → Courier.'
            : '';
        throw new AppError(502, `Steadfast (HTTP ${lastStatus}): ${lastMessage || 'could not fetch that payment.'}${authHint}`);
    },
};

export default SteadfastService;
