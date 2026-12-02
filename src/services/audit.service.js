const AuditLog = require('../models/AuditLog');

/**
 * Records an audit entry. Never throws - an audit failure must not break the request.
 * opts: { entityType, entityId, meta, actor }
 */
exports.log = async (req, action, { entityType, entityId, meta, actor } = {}) => {
  try {
    const user = actor || (req && req.user);
    await AuditLog.create({
      action,
      actor: user?._id,
      actorRole: user?.role,
      entityType,
      entityId: entityId ? String(entityId) : undefined,
      ip: req?.ip,
      userAgent: req?.headers?.['user-agent'],
      meta,
    });
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
};
