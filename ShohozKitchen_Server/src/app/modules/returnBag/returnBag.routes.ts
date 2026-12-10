import express from 'express';
import { z } from 'zod';
import ReturnBagController from './returnBag.controller';
import { authMiddleware, authorizeRoles } from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';

const router = express.Router();

// Parcels the courier brings back are scanned in by whoever unpacks them — the order desk
// (editors) as well as admins. Reopening a closed bag stays with admins.
const desk = [authMiddleware, authorizeRoles('admin', 'editor')];
const admin = [authMiddleware, authorizeRoles('admin')];

const createValidation = z.object({ body: z.object({ note: z.string().max(500).optional() }).optional() });
const scanValidation = z.object({ body: z.object({ code: z.string().trim().min(1, 'Nothing was scanned').max(300) }) });

// Cancel by scan (above '/:id', which would otherwise catch "cancel-lookup").
const lookupValidation = z.object({ query: z.object({ code: z.string().trim().min(1, 'Nothing was scanned').max(300) }) });
const cancelValidation = z.object({ body: z.object({ orderId: z.string().regex(/^[0-9a-f]{24}$/i, 'Unknown order') }) });
router.get('/cancel-lookup', ...desk, validateRequest(lookupValidation), ReturnBagController.cancelLookup);
router.post('/cancel', ...desk, validateRequest(cancelValidation), ReturnBagController.cancelByScan);

router.get('/', ...desk, ReturnBagController.list);
router.post('/', ...desk, validateRequest(createValidation), ReturnBagController.create);
router.get('/:id', ...desk, ReturnBagController.getById);
router.post('/:id/scan', ...desk, validateRequest(scanValidation), ReturnBagController.scan);
router.patch('/:id/close', ...desk, ReturnBagController.close);
router.patch('/:id/reopen', ...admin, ReturnBagController.reopen);

export const ReturnBagRoutes = router;
