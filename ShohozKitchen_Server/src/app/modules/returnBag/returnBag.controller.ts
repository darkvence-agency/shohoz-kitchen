import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import ReturnBagService from './returnBag.service';

const ReturnBagController = {
    // GET /api/return-bags/cancel-lookup?code=…  — what a scan points at, before cancelling
    cancelLookup: catchAsync(async (req: Request, res: Response) => {
        const data = await ReturnBagService.lookupForCancel(String(req.query.code || ''));
        sendResponse(res, { statusCode: 200, success: true, message: 'Order found', data });
    }),

    // POST /api/return-bags/cancel  { orderId }  — after staff confirmed on screen
    cancelByScan: catchAsync(async (req: Request, res: Response) => {
        const order: any = await ReturnBagService.cancelByScan(req.body.orderId, req.user!.userId);
        sendResponse(res, { statusCode: 200, success: true, message: `${order?.orderId || 'Order'} cancelled`, data: { _id: order?._id, orderId: order?.orderId, status: order?.status } });
    }),

    list: catchAsync(async (req: Request, res: Response) => {
        const { bags, meta } = await ReturnBagService.list(req.query as Record<string, unknown>);
        sendResponse(res, { statusCode: 200, success: true, message: 'Return bags fetched', data: bags, meta });
    }),

    getById: catchAsync(async (req: Request, res: Response) => {
        const bag = await ReturnBagService.getById(req.params.id);
        sendResponse(res, { statusCode: 200, success: true, message: 'Return bag fetched', data: bag });
    }),

    create: catchAsync(async (req: Request, res: Response) => {
        const bag = await ReturnBagService.create(req.user!.userId, req.body?.note);
        sendResponse(res, { statusCode: 201, success: true, message: `${bag.bagNo} opened`, data: bag });
    }),

    scan: catchAsync(async (req: Request, res: Response) => {
        const result = await ReturnBagService.scan(req.params.id, req.body.code, req.user!.userId);
        sendResponse(res, { statusCode: 200, success: true, message: `${result.item.orderId} marked returned`, data: result });
    }),

    close: catchAsync(async (req: Request, res: Response) => {
        const bag = await ReturnBagService.close(req.params.id, req.user!.userId);
        sendResponse(res, { statusCode: 200, success: true, message: `${bag.bagNo} closed`, data: bag });
    }),

    reopen: catchAsync(async (req: Request, res: Response) => {
        const bag = await ReturnBagService.reopen(req.params.id);
        sendResponse(res, { statusCode: 200, success: true, message: `${bag.bagNo} reopened`, data: bag });
    }),
};

export default ReturnBagController;
