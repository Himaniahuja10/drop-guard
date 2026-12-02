const Notification = require('../models/Notification');
const asyncHandler = require('../utils/asyncHandler');

// The logged-in user's own notification inbox (shows emails + mock SMS)
exports.mine = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ user: req.user._id })
    .sort('-createdAt')
    .limit(50)
    .populate('package', 'trackingId courier status');
  res.json({ success: true, count: notifications.length, notifications });
});
