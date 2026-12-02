const mongoose = require('mongoose');

const STATUSES = ['RECEIVED', 'NOTIFIED', 'COLLECTED', 'RETURNED'];

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES, required: true },
    note: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const packageSchema = new mongoose.Schema(
  {
    trackingId: { type: String, required: true, unique: true }, // e.g. PKG-20261123-A7K2
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    courier: { type: String, required: true, trim: true }, // Amazon, Flipkart, Delhivery...
    description: { type: String, trim: true },
    isHighValue: { type: Boolean, default: false },
    storageLocation: { type: String, trim: true }, // Shelf A2, Locker 5...

    status: { type: String, enum: STATUSES, default: 'RECEIVED', index: true },
    history: [historySchema],

    // Pickup verification: only the HASH is stored, never the plain code
    codeHash: { type: String, select: false },
    failedAttempts: { type: Number, default: 0 },

    receivedAt: { type: Date, default: Date.now, index: true },
    collectedAt: Date,
    handedOverBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    collectedByName: String, // who actually walked away with it
    collectedByRecipient: Boolean, // false => someone else picked up (risk flag)

    // Day 2 features
    flags: [{ type: String }], // HIGH_VALUE, MULTIPLE_FAILED_ATTEMPTS, THIRD_PARTY_PICKUP, OVERDUE
    remindersSent: { type: Number, default: 0 },
  },
  { timestamps: true }
);

packageSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.codeHash;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Package', packageSchema);
module.exports.STATUSES = STATUSES;
