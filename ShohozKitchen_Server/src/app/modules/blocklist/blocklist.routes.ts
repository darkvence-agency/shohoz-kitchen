import express, { Request, Response } from 'express';
import { z } from 'zod';
import { authMiddleware, authorizeRoles } from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import BlocklistService from './blocklist.service';

// Mounted at /api/blocklist. Deciding who may not order is for admins (super admin
// always passes), not the order desk.
const router = express.Router();
const admin = [authMiddleware, authorizeRoles('admin')];

const kind = z.enum(['phone', 'ip'], { errorMap: () => ({ message: 'Choose phone or IP' }) });
const addValidation = z.object({
    body: z.object({
        kind,
        value: z.string().trim().min(1, 'Enter a phone number or an IP address').max(64),
        reason: z.string().max(300, 'Reason is too long').optional(),
    }),
});
const fromOrderValidation = z.object({
    params: z.object({ orderId: z.string().regex(/^[0-9a-f]{24}$/i, 'Unknown order') }),
    body: z.object({ phone: z.boolean().optional(), ip: z.boolean().optional(), reason: z.string().max(300).optional() }),
});

router.get('/', ...admin, catchAsync(async (req: Request, res: Response) => {
    const { items, meta } = await BlocklistService.list(req.query as Record<string, unknown>);
    sendResponse(res, { statusCode: 200, success: true, message: 'Block list', data: items, meta });
}));

router.post('/', ...admin, validateRequest(addValidation), catchAsync(async (req: Request, res: Response) => {
    const doc = await BlocklistService.add(req.body.kind, req.body.value, String(req.body.reason || ''), req.user?.userId);
    sendResponse(res, { statusCode: 201, success: true, message: `${doc.value} blocked`, data: doc });
}));

router.post('/from-order/:orderId', ...admin, validateRequest(fromOrderValidation), catchAsync(async (req: Request, res: Response) => {
    const data = await BlocklistService.blockFromOrder(req.params.orderId, {
        phone: req.body.phone === true, ip: req.body.ip === true, reason: String(req.body.reason || ''),
    }, req.user?.userId);
    const message = data.added.length ? `Blocked ${data.added.join(', ')}` : 'Nothing new was blocked';
    sendResponse(res, { statusCode: 200, success: true, message, data });
}));

router.delete('/:id', ...admin, catchAsync(async (req: Request, res: Response) => {
    const doc = await BlocklistService.remove(req.params.id);
    sendResponse(res, { statusCode: 200, success: true, message: `${doc.value} unblocked`, data: doc });
}));

export const BlocklistRoutes = router;
