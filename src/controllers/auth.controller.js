const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { requireFields } = require('../utils/validate');
const audit = require('../services/audit.service');

const signToken = (user) => jwt.sign({ sub: user._id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

// Public: residents sign up themselves
exports.register = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'email', 'password', 'unit']);
  const { name, email, password, phone, unit } = req.body;

  const user = await User.create({ name, email, password, phone, unit, role: 'resident' });
  await audit.log(req, 'USER_REGISTERED', { entityType: 'User', entityId: user._id, actor: user });

  res.status(201).json({ success: true, token: signToken(user), user });
});

exports.login = asyncHandler(async (req, res) => {
  requireFields(req.body, ['email', 'password']);
  const user = await User.findOne({ email: String(req.body.email).toLowerCase() }).select('+password');

  const ok = user && user.isActive && (await user.comparePassword(req.body.password));
  if (!ok) {
    await audit.log(req, 'LOGIN_FAILED', { meta: { email: req.body.email } });
    throw new ApiError(401, 'Invalid email or password');
  }

  await audit.log(req, 'LOGIN', { entityType: 'User', entityId: user._id, actor: user });
  res.json({ success: true, token: signToken(user), user });
});

exports.me = (req, res) => res.json({ success: true, user: req.user });

// Admin only: create reception staff or another admin
exports.createStaff = asyncHandler(async (req, res) => {
  requireFields(req.body, ['name', 'email', 'password']);
  const role = req.body.role === 'admin' ? 'admin' : 'staff';
  const user = await User.create({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password,
    phone: req.body.phone,
    role,
  });
  await audit.log(req, 'STAFF_CREATED', { entityType: 'User', entityId: user._id, meta: { role } });
  res.status(201).json({ success: true, user });
});
