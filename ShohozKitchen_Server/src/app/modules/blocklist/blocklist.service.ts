import net from 'net';
import { Blocked } from './blocklist.model';
import { Order } from '../order/order.model';
import { User } from '../user/user.model';
import { normalizePhone, escapeRegex } from '../fraud/fraud.rules';
import AppError from '../../utils/AppError';

export type BlockKind = 'phone' | 'ip';

/** The address as Express reports it, minus the IPv4-in-IPv6 prefix; '' when it is not an IP. */
export function normalizeIp(raw: unknown): string {
    const ip = String(raw ?? '').trim().replace(/^::ffff:/i, '');
    return net.isIP(ip) ? ip : '';
}

/** The stored form of a phone or IP, or a 400 explaining what is wrong with it. */
function normalize(kind: BlockKind, raw: unknown): string {
    const value = kind === 'phone' ? normalizePhone(raw) : normalizeIp(raw);
    if (!value) throw new AppError(400, kind === 'phone' ? 'That is not a phone number' : 'That is not an IP address (e.g. 103.25.10.4)');
    return value;
}

async function staffName(id?: string): Promise<string> {
    if (!id) return '';
    const u: any = await User.findById(id).select('firstName lastName email').lean();
    return u ? [u.firstName, u.lastName].filter((s: string) => s && s !== '.').join(' ').trim() || u.email || '' : '';
}

const BlocklistService = {
    async list(query: Record<string, unknown>) {
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
        const filter: Record<string, unknown> = {};
        if (query.kind === 'phone' || query.kind === 'ip') filter.kind = query.kind;
        const q = String(query.search || '').trim();
        if (q) filter.$or = [{ value: { $regex: escapeRegex(q.replace(/\D/g, '') || q), $options: 'i' } }, { reason: { $regex: escapeRegex(q), $options: 'i' } }];
        const [items, total] = await Promise.all([
            Blocked.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            Blocked.countDocuments(filter),
        ]);
        return { items, meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
    },

    async add(kind: BlockKind, raw: unknown, reason: string, actorId?: string, orderId = '') {
        const value = normalize(kind, raw);
        if (await Blocked.exists({ kind, value })) throw new AppError(409, `${value} is already blocked.`);
        return Blocked.create({ kind, value, reason: reason.trim(), orderId, createdBy: actorId || null, createdByName: await staffName(actorId) });
    },

    async remove(id: string) {
        const doc = await Blocked.findByIdAndDelete(id).lean();
        if (!doc) throw new AppError(404, 'Not on the block list');
        return doc;
    },

    /** Block an order's phone and/or the IP it was placed from; already-blocked ones are skipped. */
    async blockFromOrder(orderId: string, opts: { phone: boolean; ip: boolean; reason: string }, actorId?: string) {
        const order: any = await Order.findById(orderId).select('+customerIp orderId shippingAddress.phone').lean();
        if (!order) throw new AppError(404, 'Order not found');
        const wanted: [BlockKind, string][] = [];
        if (opts.phone) wanted.push(['phone', normalizePhone(order.shippingAddress?.phone)]);
        if (opts.ip) wanted.push(['ip', normalizeIp(order.customerIp)]);
        if (!wanted.length) throw new AppError(400, 'Pick the phone, the IP, or both');
        const added: string[] = [];
        const skipped: string[] = [];
        for (const [kind, value] of wanted) {
            if (!value) { skipped.push(kind === 'ip' ? 'IP (not recorded on this order)' : 'phone (not valid)'); continue; }
            if (await Blocked.exists({ kind, value })) { skipped.push(`${value} (already blocked)`); continue; }
            await this.add(kind, value, opts.reason || `Blocked from order ${order.orderId}`, actorId, order.orderId);
            added.push(value);
        }
        return { added, skipped };
    },

    /**
     * Refuses a website order from a blocked phone or IP. One message for both, so the
     * customer learns nothing about how they were matched.
     */
    async assertNotBlocked(rawPhone: unknown, rawIp: unknown): Promise<void> {
        const or: Record<string, unknown>[] = [];
        const phone = normalizePhone(rawPhone);
        const ip = normalizeIp(rawIp);
        if (phone) or.push({ kind: 'phone', value: phone });
        if (ip) or.push({ kind: 'ip', value: ip });
        if (or.length && (await Blocked.exists({ $or: or }))) {
            throw new AppError(403, 'দুঃখিত, এই নম্বর থেকে এখন অনলাইনে অর্ডার নেওয়া যাচ্ছে না। অর্ডার করতে আমাদের কল করুন।');
        }
    },
};

export default BlocklistService;
