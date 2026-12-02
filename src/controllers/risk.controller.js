const Package = require('../models/Package');
const asyncHandler = require('../utils/asyncHandler');
const risk = require('../services/risk.service');

// GET /api/risk/flagged?severity=HIGH&status=COLLECTED
exports.listFlagged = asyncHandler(async (req, res) => {
  const filter = { 'flags.0': { $exists: true } };
  if (req.query.status) filter.status = String(req.query.status).toUpperCase();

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
