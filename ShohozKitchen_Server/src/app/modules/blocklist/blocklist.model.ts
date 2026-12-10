import { Schema, model } from 'mongoose';

// ── Block list ───────────────────────────────────────────────────────
// Phone numbers and IP addresses that may not place orders on the website. Staff can
// still take an order for them from the dashboard. `value` is stored normalised
// (phone: 01XXXXXXXXX, IP: without the ::ffff: prefix), so a lookup is one exact match.

const blockedSchema = new Schema(
    {
        kind: { type: String, enum: ['phone', 'ip'], required: true },
        value: { type: String, required: true, trim: true },
        reason: { type: String, default: '', trim: true, maxlength: 300 },
        // The order it was blocked from, when it came from an order page.
        orderId: { type: String, default: '' },
        createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        createdByName: { type: String, default: '' },
    },
    { timestamps: true },
);

blockedSchema.index({ kind: 1, value: 1 }, { unique: true });

export const Blocked = model('Blocked', blockedSchema);
