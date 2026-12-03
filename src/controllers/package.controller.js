const mongoose = require('mongoose');
const Package = require('../models/Package');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { requireFields } = require('../utils/validate');
const audit = require('../services/audit.service');
const codes = require('../services/code.service');
const qr = require('../services/qr.service');
const notifications = require('../services/notification.service');
const reminders = require('../jobs/reminder.queue');
const aging = require('../utils/aging');
const env = require('../config/env');

const MAX_FAILED_ATTEMPTS = 5; // package locks after this many wrong codes
const FLAG_AFTER_ATTEMPTS = 3; // risk flag raised after this many
const PENDING = ['RECEIVED', 'NOTIFIED'];
const USER_FIELDS = 'name unit email phone';

const findByIdOrTracking = (idOrTracking) =>
  mongoose.isValidObjectId(idOrTracking) ? { _id: idOrTracking } : { trackingId: String(idOrTracking).toUpperCase() };

/* ---------- Step 4 + 5: intake + notify ---------- */
exports.createPackage = asyncHandler(async (req, res) => {
  requireFields(req.body, ['recipientId', 'courier']);
  const { recipientId, courier, description, isHighValue, storageLocation } = req.body;

  const recipient = await User.findOne({ _id: recipientId, role: 'resident', isActive: true });
  if (!recipient) throw new ApiError(404, 'Recipient not found');

  const trackingId = codes.generateTrackingId();
  const code = codes.generateCode();

  const pkg = await Package.create({
    trackingId,
    recipient: recipient._id,
    receivedBy: req.user._id,
    courier,
    description,
    isHighValue: !!isHighValue,
    storageLocation,
    flags: isHighValue ? ['HIGH_VALUE'] : [],
    codeHash: codes.hashCode(trackingId, code),
    history: [{ status: 'RECEIVED', by: req.user._id, note: `Received at reception from ${courier}` }],
  });

  await audit.log(req, 'PACKAGE_RECEIVED', {
    entityType: 'Package',
    entityId: pkg._id,
    meta: { trackingId, recipient: recipient._id, courier, isHighValue: !!isHighValue },
  });

  // Notify the resident. In-app is instant (database only); email + SMS go out in the background
  // so this request never waits on a slow or blocked mail server.
  let inApp = null;
  try {
    inApp = await notifications.notifyInApp(pkg, recipient, code);
  } catch (err) {
    console.error('In-app notification error:', err.message);
  }
  notifications
    .sendExternal(pkg, recipient, code)
    .then((results) =>
      audit.log(req, 'RESIDENT_NOTIFIED', {
        entityType: 'Package',
        entityId: pkg._id,
        meta: [inApp, ...results].filter(Boolean).map((d) => ({ channel: d.channel, status: d.status })),
      })
    )
    .catch((err) => console.error('Email/SMS error:', err.message));
  const delivery = [inApp, { channel: 'EMAIL', status: 'QUEUED' }, { channel: 'SMS', status: 'QUEUED' }].filter(Boolean);

  // Day 2: schedule automatic reminders (stop automatically once collected)
  let remindersScheduled = 0;
  try {
    remindersScheduled = await reminders.scheduleReminders(pkg);
  } catch (err) {
    console.error('Could not schedule reminders:', err.message);
  }

  const response = {
    success: true,
    package: pkg,
    remindersScheduled,
    notifications: delivery.map((d) => ({ channel: d.channel, status: d.status, previewUrl: d.previewUrl })),
  };
  if (!env.isProd) response.devOnly = { code, qrDataUrl: await qr.toDataURL(trackingId, code) };
  res.status(201).json(response);
});

/* ---------- Resident: show / rotate pickup QR ---------- */
exports.generatePickupQr = asyncHandler(async (req, res) => {
  const pkg = await Package.findById(req.params.id);
  if (!pkg) throw new ApiError(404, 'Package not found');
  if (String(pkg.recipient) !== String(req.user._id)) throw new ApiError(403, 'This package is not yours');
  if (!PENDING.includes(pkg.status)) throw new ApiError(400, `Package already ${pkg.status.toLowerCase()}`);

  const code = codes.generateCode();
  pkg.codeHash = codes.hashCode(pkg.trackingId, code);
  pkg.failedAttempts = 0; // fresh code also unlocks a locked package
  await pkg.save();

  await audit.log(req, 'PICKUP_CODE_GENERATED', { entityType: 'Package', entityId: pkg._id });
  res.json({ success: true, trackingId: pkg.trackingId, code, qrDataUrl: await qr.toDataURL(pkg.trackingId, code) });
});

/* ---------- Step 6: pickup verification ---------- */
/**
 * POST /api/packages/verify-pickup  (staff, admin)
 * Body: { trackingId, code }  OR  { qrPayload }
 * Optional: { collectedByRecipient: false, collectedByName: "Neighbour name" }
 */
exports.verifyPickup = asyncHandler(async (req, res) => {
  let { trackingId, code } = req.body;
  if (req.body.qrPayload) {
    const parsed = qr.parsePayload(req.body.qrPayload);
    if (!parsed) throw new ApiError(400, 'Invalid QR payload');
    ({ trackingId, code } = parsed);
  }
  requireFields({ trackingId, code }, ['trackingId', 'code']);

  const pkg = await Package.findOne({ trackingId: String(trackingId).trim().toUpperCase() })
    .select('+codeHash')
    .populate('recipient', USER_FIELDS);
  if (!pkg) throw new ApiError(404, 'Package not found');

  if (!PENDING.includes(pkg.status)) {
    await audit.log(req, 'PICKUP_REJECTED', { entityType: 'Package', entityId: pkg._id, meta: { reason: `already ${pkg.status}` } });
    throw new ApiError(400, `Package already ${pkg.status.toLowerCase()}`);
  }

  if (pkg.failedAttempts >= MAX_FAILED_ATTEMPTS) {
    await audit.log(req, 'PICKUP_REJECTED', { entityType: 'Package', entityId: pkg._id, meta: { reason: 'locked' } });
    throw new ApiError(423, 'Package locked after too many wrong codes. The resident must generate a new code from the app.');
  }

  if (!codes.verifyCode(pkg.trackingId, code, pkg.codeHash)) {
    pkg.failedAttempts += 1;
    if (pkg.failedAttempts >= FLAG_AFTER_ATTEMPTS && !pkg.flags.includes('MULTIPLE_FAILED_ATTEMPTS')) {
      pkg.flags.push('MULTIPLE_FAILED_ATTEMPTS');
    }
    await pkg.save();
    await audit.log(req, 'PICKUP_FAILED', {
      entityType: 'Package',
      entityId: pkg._id,
      meta: { attempts: pkg.failedAttempts },
    });
    const left = MAX_FAILED_ATTEMPTS - pkg.failedAttempts;
    throw new ApiError(401, left > 0 ? `Invalid code. ${left} attempt(s) left.` : 'Invalid code. Package is now locked.');
  }

  // Code is valid. Was the person at the desk the recipient?
  const byRecipient = !(req.body.collectedByRecipient === false || req.body.collectedByRecipient === 'false');
  if (!byRecipient) requireFields(req.body, ['collectedByName']);
  const byName = byRecipient ? pkg.recipient.name : String(req.body.collectedByName).trim();
  // Risk flags raised by a third-party pickup (extra severe for high-value packages)
  const extraFlags = byRecipient ? [] : ['THIRD_PARTY_PICKUP', ...(pkg.isHighValue ? ['HIGH_VALUE_THIRD_PARTY'] : [])];

  // Atomic claim: only one request can flip PENDING -> COLLECTED
  const updated = await Package.findOneAndUpdate(
    { _id: pkg._id, status: { $in: PENDING } },
    {
      $set: {
        status: 'COLLECTED',
        collectedAt: new Date(),
        handedOverBy: req.user._id,
        collectedByName: byName,
        collectedByRecipient: byRecipient,
        failedAttempts: 0,
      },
      $unset: { codeHash: '' }, // code is dead after use
      $push: {
        history: {
          status: 'COLLECTED',
          by: req.user._id,
          note: byRecipient ? 'Collected by recipient' : `Collected by someone else: ${byName}`,
        },
      },
      ...(extraFlags.length ? { $addToSet: { flags: { $each: extraFlags } } } : {}),
    },
    { new: true }
  ).populate('recipient', USER_FIELDS);
  if (!updated) throw new ApiError(409, 'Package was just collected by another request');

  await audit.log(req, 'PICKUP_VERIFIED', {
    entityType: 'Package',
    entityId: pkg._id,
    meta: { byRecipient, collectedByName: byName, method: req.body.qrPayload ? 'QR' : 'CODE' },
  });

  reminders.cancelReminders(pkg._id).catch((e) => console.error('Cancel reminders failed:', e.message));

  // Tell the resident their package left the desk (non-blocking)
  notifications.notifyCollected(updated, updated.recipient, { byName, byRecipient }).catch((e) => console.error(e.message));

  res.json({ success: true, message: 'Pickup verified', package: updated });
});

/* ---------- Step 7: list, detail, history ---------- */
exports.listPackages = asyncHandler(async (req, res) => {
  const { status, courier, flagged, recipient, search } = req.query;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);

  const filter = {};
  if (req.user.role === 'resident') filter.recipient = req.user._id; // residents only ever see their own
  else if (recipient && mongoose.isValidObjectId(recipient)) filter.recipient = recipient;

  if (status) filter.status = String(status).toUpperCase();
  if (courier) filter.courier = new RegExp(String(courier).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (flagged === 'true') filter['flags.0'] = { $exists: true };
  if (search) filter.trackingId = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

  const [packages, total] = await Promise.all([
    Package.find(filter)
      .sort('-receivedAt')
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('recipient', USER_FIELDS),
    Package.countDocuments(filter),
  ]);
  res.json({ success: true, page, limit, total, pages: Math.ceil(total / limit), packages });
});

const loadAuthorized = async (req) => {
  const pkg = await Package.findOne(findByIdOrTracking(req.params.id))
    .populate('recipient', USER_FIELDS)
    .populate('receivedBy handedOverBy', 'name role')
    .populate('history.by', 'name role');
  if (!pkg) throw new ApiError(404, 'Package not found');
  if (req.user.role === 'resident' && String(pkg.recipient._id) !== String(req.user._id)) {
    throw new ApiError(403, 'This package is not yours');
  }
  return pkg;
};

exports.getPackage = asyncHandler(async (req, res) => {
  const pkg = await loadAuthorized(req);
  const hours = aging.ageHours(pkg.receivedAt, pkg.collectedAt || Date.now());
  res.json({ success: true, package: pkg, ageHours: hours, ageBucket: aging.bucketFor(hours) });
});

exports.getHistory = asyncHandler(async (req, res) => {
  const pkg = await loadAuthorized(req);
  const result = {
    success: true,
    trackingId: pkg.trackingId,
    status: pkg.status,
    timeline: pkg.history.map((h) => ({ status: h.status, note: h.note, at: h.at, by: h.by ? { name: h.by.name, role: h.by.role } : null })),
  };
  // Detailed audit trail (incl. failed attempts, IPs) is for staff/admin only
  if (req.user.role !== 'resident') {
    result.auditTrail = await AuditLog.find({ entityType: 'Package', entityId: String(pkg._id) })
      .sort('createdAt')
      .populate('actor', 'name role');
  }
  res.json(result);
});

/* ---------- Step 8: pending pickup dashboard ---------- */
exports.getPending = asyncHandler(async (req, res) => {
  const { courier, recipient, minAgeHours } = req.query;
  const now = Date.now();

  const filter = { status: { $in: PENDING } };
  if (courier) filter.courier = new RegExp(String(courier).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (recipient && mongoose.isValidObjectId(recipient)) filter.recipient = recipient;
  if (minAgeHours) filter.receivedAt = { $lte: new Date(now - Number(minAgeHours) * 36e5) };

  const docs = await Package.find(filter).sort('receivedAt').populate('recipient', USER_FIELDS).lean(); // oldest first

  const buckets = Object.fromEntries(aging.BUCKET_LABELS.map((l) => [l, 0]));
  const packages = docs.map((p) => {
    const hours = aging.ageHours(p.receivedAt, now);
    const bucket = aging.bucketFor(hours);
    buckets[bucket] += 1;
    return { ...p, ageHours: hours, ageBucket: bucket };
  });

  res.json({
    success: true,
    summary: {
      total: packages.length,
      highValue: packages.filter((p) => p.isHighValue).length,
      flagged: packages.filter((p) => p.flags && p.flags.length).length,
      buckets,
    },
    packages,
  });
});
