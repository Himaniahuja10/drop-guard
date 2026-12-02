const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, index: true }, // LOGIN, PACKAGE_RECEIVED, PICKUP_VERIFIED...
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    actorRole: String,
    entityType: String, // 'Package' | 'User'
    entityId: String,
    ip: String,
    userAgent: String,
    meta: mongoose.Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Audit logs are append-only: block updates and deletes at the model level
['updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndDelete', 'deleteOne', 'deleteMany'].forEach((op) => {
  auditLogSchema.pre(op, function () {
    throw new Error('Audit logs are immutable');
  });
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
