const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const asyncHandler = require('../utils/asyncHandler');

// GET /api/audit-logs?action=PICKUP_FAILED&actor=<id>&entityId=<id>&from=2026-11-01&to=2026-11-30&page=1&limit=50
exports.list = asyncHandler(async (req, res) => {
  const { action, actor, entityId, from, to } = req.query;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);

  const filter = {};
  if (action) filter.action = String(action).toUpperCase();
  if (actor && mongoose.isValidObjectId(actor)) filter.actor = actor;
  if (entityId) filter.entityId = String(entityId);
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('actor', 'name role email'),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ success: true, page, limit, total, pages: Math.ceil(total / limit), logs });
});

exports.actions = asyncHandler(async (_req, res) => {
  res.json({ success: true, actions: (await AuditLog.distinct('action')).sort() });
});
