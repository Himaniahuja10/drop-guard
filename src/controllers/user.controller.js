const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const audit = require('../services/audit.service');

// Staff searches residents by name / unit / email when recording a package
exports.searchResidents = asyncHandler(async (req, res) => {
  const q = String(req.query.search || '').trim();
  const filter = { role: 'resident', isActive: true };
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { unit: rx }, { email: rx }];
  }
  const residents = await User.find(filter).sort('unit name').limit(20);
  res.json({ success: true, count: residents.length, residents });
});

// Admin: list reception staff + admins
exports.listStaff = asyncHandler(async (_req, res) => {
  const staff = await User.find({ role: { $in: ['staff', 'admin'] } }).sort('role name');
  res.json({ success: true, count: staff.length, staff });
});

// Admin: deactivate / reactivate any account (cannot deactivate yourself)
exports.setActive = asyncHandler(async (req, res) => {
  if (typeof req.body.isActive !== 'boolean') throw new ApiError(400, 'isActive (true/false) is required');
  if (String(req.params.id) === String(req.user._id)) throw new ApiError(400, 'You cannot change your own active status');

  const user = await User.findByIdAndUpdate(req.params.id, { isActive: req.body.isActive }, { new: true });
  if (!user) throw new ApiError(404, 'User not found');

  await audit.log(req, req.body.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', { entityType: 'User', entityId: user._id });
  res.json({ success: true, user });
});
