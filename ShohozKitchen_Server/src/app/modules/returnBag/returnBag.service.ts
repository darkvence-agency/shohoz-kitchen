import { Types } from 'mongoose';
import { ReturnBag } from './returnBag.model';
import { Order } from '../order/order.model';
import { OrderCounter, formatOrderId, parseOrderId } from '../order/orderCounter.model';
import OrderService from '../order/order.service';
import { User } from '../user/user.model';
import { escapeRegex } from '../fraud/fraud.rules';
import AppError from '../../utils/AppError';

/** Bag numbers come from the same counter collection as order numbers, under their own key. */
async function nextBagNo(): Promise<string> {
    const c = await OrderCounter.findOneAndUpdate({ _id: 'returnBag' }, { $inc: { seq: 1 } }, { upsert: true, new: true }).lean();
    return `BAG-${String(c?.seq || 1).padStart(4, '0')}`;
}

async function staffName(id: string): Promise<string> {
    const u: any = await User.findById(id).select('firstName lastName email').lean();
    return u ? [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email || '' : '';
}

/**
 * What a scan might be. A handheld scanner types what the code holds: Steadfast's
 * consignment ID or tracking code, a link with the tracking code at the end, our own
 * label's barcode (consignment ID, or the order number before booking), or the invoice
 * we sent Steadfast (SK-0050-ab12c).
 */
export function scanCandidates(raw: unknown): string[] {
    const text = String(raw ?? '').trim().slice(0, 300);
    if (!text) return [];
    const out = [text];
    if (/^https?:\/\//i.test(text)) {
        try {
            const url = new URL(text);
            out.push(...url.pathname.split('/').filter(Boolean).reverse());
            url.searchParams.forEach((v) => out.push(v));
        } catch {
            // not a link after all
        }
    }
    return Array.from(new Set(out.map((s) => s.trim()).filter((s) => s && s.length <= 64)));
}

const OPEN_FOR_RETURN = (s: string) => !['returned', 'refunded', 'delivered'].includes(s);

/** The order and parcel a scanned code points at, or null. */
async function findParcel(code: string): Promise<{ order: any; pkg: any } | null> {
    for (const c of scanCandidates(code)) {
        // Steadfast consignment ID / tracking code.
        const exact = new RegExp(`^${escapeRegex(c)}$`, 'i');
        const byCourier: any = await Order.findOne({ $or: [{ 'packages.consignmentId': c }, { 'packages.trackingNumber': exact }] });
        if (byCourier) {
            const pkg = byCourier.packages.find((p: any) => p.consignmentId === c || exact.test(p.trackingNumber || ''));
            if (pkg) return { order: byCourier, pkg };
        }

        // The invoice we send Steadfast: order number + the last 5 characters of the package id.
        const inv = /^([a-z]+[\s-]*\d{1,9})-([0-9a-f]{5})$/i.exec(c);
        // Or the order number itself (our label's barcode before the parcel was booked).
        const parsed = parseOrderId(inv ? inv[1] : c);
        if (!parsed) continue;
        const order: any = await Order.findOne({ orderId: formatOrderId(parsed.n, parsed.prefix) });
        if (!order) continue;
        if (inv) {
            const pkg = order.packages.find((p: any) => String(p._id).slice(-5).toLowerCase() === inv[2].toLowerCase());
            if (pkg) return { order, pkg };
            continue;
        }
        const open = order.packages.filter((p: any) => OPEN_FOR_RETURN(p.status));
        if (open.length > 1) {
            throw new AppError(409, `${order.orderId} went out as ${open.length} parcels. Scan the courier label on the parcel instead of the order number.`);
        }
        const pkg = open[0] || order.packages[0];
        if (pkg) return { order, pkg };
    }
    return null;
}

const ReturnBagService = {
    async list(query: Record<string, unknown>) {
        const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
        const page = Math.max(Number(query.page) || 1, 1);
        const filter: any = {};
        if (query.status === 'open' || query.status === 'closed') filter.status = query.status;
        const [bags, total] = await Promise.all([
            ReturnBag.aggregate([
                { $match: filter },
                { $sort: { createdAt: -1 } },
                { $skip: (page - 1) * limit },
                { $limit: limit },
                {
                    $project: {
                        bagNo: 1, status: 1, note: 1, createdByName: 1, closedByName: 1, closedAt: 1, createdAt: 1, updatedAt: 1,
                        itemCount: { $size: '$items' },
                        totalValue: { $sum: '$items.total' },
                    },
                },
            ]),
            ReturnBag.countDocuments(filter),
        ]);
        return { bags, meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
    },

    async getById(id: string) {
        if (!Types.ObjectId.isValid(id)) throw new AppError(404, 'Bag not found');
        const bag = await ReturnBag.findById(id).lean();
        if (!bag) throw new AppError(404, 'Bag not found');
        return bag;
    },

    async create(actorId: string, note?: string) {
        return ReturnBag.create({
            bagNo: await nextBagNo(),
            note: String(note || '').trim().slice(0, 500),
            createdBy: actorId,
            createdByName: await staffName(actorId),
        });
    },

    /**
     * One scan: find the parcel, mark it returned (its goods go back into stock) and add it
     * to the bag. Refused for a parcel that is already in this bag or was already returned.
     */
    async scan(bagId: string, code: string, actorId: string) {
        const bag: any = await this.getById(bagId);
        if (bag.status !== 'open') throw new AppError(409, `${bag.bagNo} is closed. Open a new bag to scan more parcels.`);

        const text = String(code || '').trim();
        if (!text) throw new AppError(400, 'Nothing was scanned.');
        const found = await findParcel(text);
        if (!found) throw new AppError(404, `No parcel matches "${text.slice(0, 64)}".`);
        const { order, pkg } = found;

        if (bag.items.some((it: any) => String(it.packageId) === String(pkg._id))) {
            throw new AppError(409, `${order.orderId} is already in this bag.`);
        }
        if (pkg.status === 'returned' || pkg.status === 'refunded') {
            const other: any = await ReturnBag.findOne({ 'items.packageId': pkg._id }).select('bagNo').lean();
            throw new AppError(409, other ? `${order.orderId} was already scanned into ${other.bagNo}.` : `${order.orderId} is already marked ${pkg.status}.`);
        }

        const { prevStatus, restocked } = await OrderService.receiveReturnedPackage(order._id, pkg._id, actorId, `Courier return received in ${bag.bagNo}`);

        const item = {
            _id: new Types.ObjectId(),
            order: order._id,
            orderId: order.orderId || '',
            packageId: pkg._id,
            code: text.slice(0, 300),
            consignmentId: pkg.consignmentId || '',
            trackingNumber: pkg.trackingNumber || '',
            customerName: order.shippingAddress?.fullName || '',
            phone: order.shippingAddress?.phone || '',
            total: Number(order.total) || 0,
            items: (order.items || []).map((it: any) => `${it.quantity} × ${it.name}`).join(', ').slice(0, 500),
            prevStatus,
            courierStatus: pkg.courierStatus || '',
            restocked,
            scannedBy: actorId,
            scannedByName: await staffName(actorId),
            scannedAt: new Date(),
        };
        await ReturnBag.updateOne({ _id: bag._id }, { $push: { items: item } });

        // Steadfast normally reports a parcel coming back as cancelled; say so when it does not.
        const courier = String(pkg.courierStatus || '').toLowerCase();
        const warning = pkg.consignmentId && courier && !courier.startsWith('cancelled')
            ? `Steadfast still shows this parcel as "${courier.replace(/_/g, ' ')}". Check it with them.`
            : '';
        return { item, warning };
    },

    async close(id: string, actorId: string) {
        const bag = await ReturnBag.findOneAndUpdate(
            { _id: id, status: 'open' },
            { $set: { status: 'closed', closedBy: actorId, closedByName: await staffName(actorId), closedAt: new Date() } },
            { new: true },
        ).lean();
        if (!bag) throw new AppError(409, 'This bag is not open.');
        return bag;
    },

    async reopen(id: string) {
        const bag = await ReturnBag.findOneAndUpdate(
            { _id: id, status: 'closed' },
            { $set: { status: 'open', closedBy: null, closedByName: '', closedAt: null } },
            { new: true },
        ).lean();
        if (!bag) throw new AppError(409, 'This bag is not closed.');
        return bag;
    },

    // ── Cancel by scan ──────────────────────────────────────────────────
    // A parcel packed but not sent yet (the customer called to cancel) is scanned at the
    // packing desk: first the order is shown, then staff confirm the cancel. Only orders
    // that have not gone to the courier: a booked parcel comes back as a return instead.

    /** What a scanned code points at, and whether it can still be cancelled here. */
    async lookupForCancel(code: string) {
        const found = await findParcel(code);
        if (!found) throw new AppError(404, `Nothing matches "${String(code).slice(0, 40)}". Scan the label again, or type the order number.`);
        const { order } = found;
        const reason = cancelBlockedReason(order);
        return {
            _id: String(order._id),
            orderId: order.orderId,
            status: order.status,
            customer: order.shippingAddress?.fullName || '',
            phone: order.shippingAddress?.phone || '',
            total: order.total ?? 0,
            items: (order.items || []).map((it: any) => ({ name: it.name, quantity: it.quantity })),
            cancellable: !reason,
            reason,
        };
    },

    /** Cancel it: the order's status rules apply, so the stock goes back once only. */
    async cancelByScan(orderId: string, actorId: string) {
        const order: any = await Order.findById(orderId).select('orderId status packages').lean();
        if (!order) throw new AppError(404, 'Order not found');
        const reason = cancelBlockedReason(order);
        if (reason) throw new AppError(409, reason);
        // The guard keeps a booking that lands between the scan and the confirm from being cancelled here.
        return OrderService.updateOrderStatus(orderId, 'cancelled', 'Cancelled by scan at the packing desk', actorId, {
            status: { $in: CANCELLABLE_BY_SCAN },
            packages: { $not: { $elemMatch: { consignmentId: { $nin: ['', null] } } } },
        });
    },
};

const CANCELLABLE_BY_SCAN = ['pending', 'confirmed', 'processing'];

/** Why this order cannot be cancelled by scan, or null when it can. */
function cancelBlockedReason(order: any): string | null {
    if (order.status === 'cancelled') return `${order.orderId} is already cancelled.`;
    if ((order.packages || []).some((p: any) => p.consignmentId)) {
        return `${order.orderId} was already sent to Steadfast. Cancel it in the Steadfast panel; when the parcel comes back, scan it into a return bag.`;
    }
    if (!CANCELLABLE_BY_SCAN.includes(order.status)) {
        return `${order.orderId} is ${String(order.status).replace(/_/g, ' ')}, so it can no longer be cancelled here.`;
    }
    return null;
}

export default ReturnBagService;
