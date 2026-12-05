const Package = require('../models/Package');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const risk = require('../services/risk.service');

// GET /api/risk/flagged?severity=HIGH&status=COLLECTED
exports.listFlagged = asyncHandler(async (req, res) => {
  const filter = { 'flags.0': { $exists: true } };
  if (req.query.status) filter.status = String(req.query.status).toUpperCase();

  // Search by tracking ID, resident name / flat / email, or the name of whoever collected it
  const search = String(req.query.search || '').trim();
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const users = await User.find({ $or: [{ name: rx }, { unit: rx }, { email: rx }] }).select('_id');
    filter.$or = [{ trackingId: rx }, { collectedByName: rx }, { recipient: { $in: users.map((u) => u._id) } }];
  }

  const docs = await Package.find(filter)
    .sort('-updatedAt')
    .limit(200)
    .populate('recipient', 'name unit')
    .populate('handedOverBy receivedBy', 'name');

  let items = docs.map((p) => {
    const riskScore = risk.score(p.flags);
    return { ...p.toJSON(), riskScore, severity: risk.severity(riskScore), reasons: risk.describe(p.flags) };
  });
  if (req.query.severity) items = items.filter((i) => i.severity === String(req.query.severity).toUpperCase());
  items.sort((a, b) => b.riskScore - a.riskScore);

  const byFlag = {};
  items.forEach((i) => i.flags.forEach((f) => (byFlag[f] = (byFlag[f] || 0) + 1)));
  res.json({ success: true, count: items.length, byFlag, packages: items });
});
