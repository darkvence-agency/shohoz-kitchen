import express, { Request, Response } from 'express';
import { z } from 'zod';
import { authMiddleware, authorizeRoles } from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import LandingPageService from './landingPage.service';

// Mounted at /api/landing-pages. The public page reads one by slug; admins build them.
const router = express.Router();
const staff = [authMiddleware, authorizeRoles('admin')];

const text = (max: number) => z.string().max(max).optional();
const body = z.object({
    title: z.string().trim().min(1, 'Give the page a name').max(120),
    slug: text(100),
    status: z.enum(['draft', 'published']).optional(),
    product: z.string().min(1, 'Choose the product this page sells'),
    headline: text(160),
    subheadline: text(300),
    heroImage: text(500),
    ctaText: text(40),
    offerText: text(160),
    offerEndsAt: z.union([z.string().datetime({ offset: true }), z.literal(''), z.null()]).optional(),
    videoUrl: text(500),
    benefits: z.array(z.string().max(200)).max(20).optional(),
    gallery: z.array(z.string().max(500)).max(12).optional(),
    description: text(5000),
    reviews: z.array(z.object({
        name: text(80), text: text(600), rating: z.number().int().min(1).max(5).optional(), image: text(500),
    })).max(20).optional(),
    faqs: z.array(z.object({ question: text(200), answer: text(1000) })).max(20).optional(),
    orderHeading: text(160),
    metaTitle: text(120),
    metaDescription: text(300),
    // The builder. Shapes are checked loosely here and cleaned field by field in
    // landingPage.sections.ts, which drops anything it does not know.
    mode: z.enum(['template', 'free']).optional(),
    template: z.enum(['classic', 'bold', 'story']).optional(),
    theme: z.record(z.string(), z.unknown()).optional(),
    sections: z.array(z.object({
        id: z.string().max(40).optional(),
        type: z.string().max(20),
        hidden: z.boolean().optional(),
        bg: z.string().max(20).optional(),
        data: z.record(z.string(), z.unknown()).optional(),
    })).max(40).optional(),
});
const createValidation = z.object({ body });
const updateValidation = z.object({ body: body.partial() });

// Public: the published page (above '/:id').
router.get('/slug/:slug', catchAsync(async (req: Request, res: Response) => {
    const data = await LandingPageService.getPublic(req.params.slug);
    sendResponse(res, { statusCode: 200, success: true, message: 'Landing page', data });
}));

router.get('/', ...staff, catchAsync(async (_req: Request, res: Response) => {
    const data = await LandingPageService.list();
    sendResponse(res, { statusCode: 200, success: true, message: 'Landing pages', data });
}));

router.get('/:id', ...staff, catchAsync(async (req: Request, res: Response) => {
    const data = await LandingPageService.getById(req.params.id);
    sendResponse(res, { statusCode: 200, success: true, message: 'Landing page', data });
}));

router.post('/', ...staff, validateRequest(createValidation), catchAsync(async (req: Request, res: Response) => {
    const data = await LandingPageService.create(req.body, req.user?.userId);
    sendResponse(res, { statusCode: 201, success: true, message: 'Landing page created', data });
}));

router.patch('/:id', ...staff, validateRequest(updateValidation), catchAsync(async (req: Request, res: Response) => {
    const data = await LandingPageService.update(req.params.id, req.body);
    sendResponse(res, { statusCode: 200, success: true, message: 'Landing page saved', data });
}));

router.delete('/:id', ...staff, catchAsync(async (req: Request, res: Response) => {
    const data = await LandingPageService.remove(req.params.id);
    sendResponse(res, { statusCode: 200, success: true, message: 'Landing page deleted', data });
}));

export const LandingPageRoutes = router;
