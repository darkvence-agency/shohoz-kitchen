import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import CourierService from './courier.service';
import config from '../../config';
import crypto from 'crypto';

/** Compare secrets in constant time, so response timing reveals nothing about them. */
const sameSecret = (a: string, b: string): boolean => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const CourierController = {
    // GET /api/courier/packages?tab=&search=&page=&limit=
    listPackages: catchAsync(async (req: Request, res: Response) => {
        const { tab, search, page, limit } = req.query;
        const result = await CourierService.listPackages({
            tab: tab as string,
            search: search as string,
            page: Number(page) || 1,
            limit: Number(limit) || 20,
        });
        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Courier packages fetched',
            meta: result.meta,
            data: result.data,
        });
    }),

    // POST /api/courier/orders/:orderId/packages/:packageId/book
    bookPackage: catchAsync(async (req: Request, res: Response) => {
        const pkg = await CourierService.bookPackage(req.params.orderId, req.params.packageId);
        sendResponse(res, { statusCode: 200, success: true, message: 'Package booked with Steadfast', data: pkg });
    }),

    // POST /api/courier/bulk-book   body: { items: [{ orderId, packageId }] }
    bulkBook: catchAsync(async (req: Request, res: Response) => {
        const result = await CourierService.bulkBook(req.body?.items || []);
        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: `Booked ${result.booked}/${result.total} package(s) with Steadfast`,
            data: result,
        });
    }),

    // GET /api/courier/orders/:orderId/packages/:packageId/status
    refreshStatus: catchAsync(async (req: Request, res: Response) => {
        const result = await CourierService.refreshStatus(req.params.orderId, req.params.packageId);
        sendResponse(res, { statusCode: 200, success: true, message: 'Courier status refreshed', data: result });
    }),

    // POST /api/courier/bulk-status   body: { items: [{ orderId, packageId }] }
    bulkRefresh: catchAsync(async (req: Request, res: Response) => {
        const result = await CourierService.bulkRefresh(req.body?.items || []);
        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: `Synced ${result.ok}/${result.total} package(s)`,
            data: result,
        });
    }),

    // GET /api/courier/counts?search= — parcels per board tab, and what needs attention
    tabCounts: catchAsync(async (req: Request, res: Response) => {
        const data = await CourierService.tabCounts(req.query.search as string | undefined);
        sendResponse(res, { statusCode: 200, success: true, message: 'Courier counts fetched', data });
    }),

    // POST /api/courier/sync-active — refresh every parcel still with the courier
    syncActive: catchAsync(async (_req: Request, res: Response) => {
        const result = await CourierService.syncActive();
        sendResponse(res, {
            statusCode: 200,
            success: true,
            message: result.total ? `Synced ${result.ok}/${result.total} parcel(s)` : 'Nothing is with the courier right now',
            data: result,
        });
    }),

    // GET /api/courier/balance
    getBalance: catchAsync(async (_req: Request, res: Response) => {
        const balance = await CourierService.getBalance();
        sendResponse(res, { statusCode: 200, success: true, message: 'Steadfast balance fetched', data: balance });
    }),

    // GET /api/courier/settings  (super admin) — where the keys come from, never the keys
    getSettings: catchAsync(async (_req: Request, res: Response) => {
        const data = await CourierService.getCredentialSettings();
        sendResponse(res, { statusCode: 200, success: true, message: 'Courier settings', data });
    }),

    // PUT /api/courier/settings  (super admin) — saved only if Steadfast accepts them
    saveSettings: catchAsync(async (req: Request, res: Response) => {
        // validateRequest checks the body but does not hand back the trimmed values.
        const apiKey = String(req.body.apiKey).trim();
        const secretKey = String(req.body.secretKey).trim();
        const data = await CourierService.saveCredentialSettings(apiKey, secretKey, req.user?.userId);
        sendResponse(res, { statusCode: 200, success: true, message: 'Steadfast keys saved', data });
    }),

    // DELETE /api/courier/settings  (super admin) — back to the server's keys, if any
    clearSettings: catchAsync(async (_req: Request, res: Response) => {
        const data = await CourierService.clearCredentialSettings();
        sendResponse(res, { statusCode: 200, success: true, message: 'Steadfast keys removed', data });
    }),

    // POST /api/courier/webhook  (public — Steadfast calls this; guarded by shared secret)
    webhook: catchAsync(async (req: Request, res: Response) => {
        // A delivery webhook marks cash-on-delivery orders paid, so an unsigned one is
        // refused outright. With no secret configured the webhook is simply off, and the
        // board's "Sync all" and the background sync keep statuses up to date instead.
        const secret = config.steadfast.webhook_secret;
        if (!secret) {
            return sendResponse(res, { statusCode: 503, success: false, message: 'Courier webhook is not configured', data: null });
        }
        const authHeader = (req.headers['authorization'] as string) || '';
        const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim();
        const provided = String(
            bearerToken ||
            (req.headers['x-webhook-secret'] as string) ||
            (req.query.secret as string) ||
            '',
        );
        if (!sameSecret(provided, secret)) {
            return sendResponse(res, { statusCode: 401, success: false, message: 'Invalid webhook secret', data: null });
        }
        const result = await CourierService.applyWebhook(req.body || {});
        sendResponse(res, { statusCode: 200, success: true, message: 'Webhook processed', data: result });
    }),
};

export default CourierController;
