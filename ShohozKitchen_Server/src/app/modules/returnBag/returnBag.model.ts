import { Schema, model } from 'mongoose';

/**
 * One parcel scanned into a bag: a snapshot of what it was when it came back, so the bag
 * still reads right after the order changes again.
 */
const bagItemSchema = new Schema({
    order: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    orderId: { type: String, default: '' },              // SK-0050
    packageId: { type: Schema.Types.ObjectId, required: true },
    code: { type: String, default: '' },                 // what the scanner read
    consignmentId: { type: String, default: '' },
    trackingNumber: { type: String, default: '' },
    customerName: { type: String, default: '' },
    phone: { type: String, default: '' },
    total: { type: Number, default: 0 },
    items: { type: String, default: '' },                // "2 × Fry pan, 1 × Knife set"
    prevStatus: { type: String, default: '' },           // the parcel's status before the scan
    courierStatus: { type: String, default: '' },        // what Steadfast last said
    restocked: { type: Boolean, default: false },        // false when a cancel had already put the stock back
    scannedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    scannedByName: { type: String, default: '' },
    scannedAt: { type: Date, default: Date.now },
}, { _id: true });

/**
 * A bag of parcels the courier brought back. Staff open a bag, scan every parcel in it
 * (each scan marks that parcel returned and puts its goods back in stock), then close it.
 */
const returnBagSchema = new Schema(
    {
        bagNo: { type: String, unique: true },           // BAG-0001
        status: { type: String, enum: ['open', 'closed'], default: 'open' },
        note: { type: String, default: '' },
        items: { type: [bagItemSchema], default: [] },
        createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        createdByName: { type: String, default: '' },
        closedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        closedByName: { type: String, default: '' },
        closedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

returnBagSchema.index({ createdAt: -1 });
returnBagSchema.index({ 'items.packageId': 1 });

export const ReturnBag = model('ReturnBag', returnBagSchema);
