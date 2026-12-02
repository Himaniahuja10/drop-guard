const Package = require('../models/Package');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');

const PENDING = ['RECEIVED', 'NOTIFIED'];
const HOURS = 36e5;
const r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
const BUCKET_NAMES = { 0: '0-1 day', 24: '1-3 days', 72: '3-7 days', older: '7+ days' };

// GET /api/analytics/overview
exports.overview = asyncHandler(async (req, res) => {
  const now = new Date();
  const since = new Date(now);
  since.setDate(since.getDate() - 13);
  since.setHours(0, 0, 0, 0);

  const pickupHours = { $divide: [{ $subtract: ['$collectedAt', '$receivedAt'] }, HOURS] };
  const day = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field } });

  const [agg] = await Package.aggregate([
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],

        pickupTime: [
          { $match: { status: 'COLLECTED', collectedAt: { $exists: true } } },
          { $group: { _id: null, avg: { $avg: pickupHours }, min: { $min: pickupHours }, max: { $max: pickupHours }, count: { $sum: 1 } } },
        ],

        // Aging buckets for packages still sitting at reception
        pendingAging: [
          { $match: { status: { $in: PENDING } } },
          { $project: { ageHours: { $max: [0, { $divide: [{ $subtract: [now, '$receivedAt'] }, HOURS] }] } } },
          { $bucket: { groupBy: '$ageHours', boundaries: [0, 24, 72, 168], default: 'older', output: { count: { $sum: 1 } } } },
        ],

        byCourier: [
          {
            $group: {
              _id: '$courier',
              total: { $sum: 1 },
              pending: { $sum: { $cond: [{ $in: ['$status', PENDING] }, 1, 0] } },
              avgPickupHours: { $avg: { $cond: [{ $eq: ['$status', 'COLLECTED'] }, pickupHours, null] } },
            },
          },
          { $sort: { total: -1 } },
          { $limit: 10 },
        ],

        staffReceived: [{ $group: { _id: '$receivedBy', received: { $sum: 1 } } }],
        staffHandedOver: [
          { $match: { handedOverBy: { $exists: true } } },
          {
            $group: {
              _id: '$handedOverBy',
              handedOver: { $sum: 1 },
              thirdParty: { $sum: { $cond: [{ $eq: ['$collectedByRecipient', false] }, 1, 0] } },
            },
          },
        ],

        receivedDaily: [
          { $match: { receivedAt: { $gte: since } } },
          { $group: { _id: day('$receivedAt'), count: { $sum: 1 } } },
        ],
        collectedDaily: [
          { $match: { collectedAt: { $gte: since } } },
          { $group: { _id: day('$collectedAt'), count: { $sum: 1 } } },
        ],

        flags: [{ $unwind: '$flags' }, { $group: { _id: '$flags', count: { $sum: 1 } } }, { $sort: { count: -1 } }],
      },
    },
  ]);

  const status = Object.fromEntries(['RECEIVED', 'NOTIFIED', 'COLLECTED', 'RETURNED'].map((s) => [s, 0]));
  agg.byStatus.forEach((s) => (status[s._id] = s.count));
  const total = Object.values(status).reduce((a, b) => a + b, 0);

  const aging = { '0-1 day': 0, '1-3 days': 0, '3-7 days': 0, '7+ days': 0 };
  agg.pendingAging.forEach((b) => (aging[BUCKET_NAMES[b._id]] = b.count));

  const pt = agg.pickupTime[0];

  // 14-day trend, with zero-filled days
  const rec = Object.fromEntries(agg.receivedDaily.map((d) => [d._id, d.count]));
  const col = Object.fromEntries(agg.collectedDaily.map((d) => [d._id, d.count]));
  const daily = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    daily.push({ date: key, received: rec[key] || 0, collected: col[key] || 0 });
  }

  const result = {
    success: true,
    totals: { all: total, pending: status.RECEIVED + status.NOTIFIED, collected: status.COLLECTED, byStatus: status },
    pickupTime: pt ? { avgHours: r1(pt.avg), fastestHours: r1(pt.min), slowestHours: r1(pt.max), sample: pt.count } : { avgHours: null, sample: 0 },
    pendingAging: aging,
    byCourier: agg.byCourier.map((c) => ({ courier: c._id, total: c.total, pending: c.pending, avgPickupHours: r1(c.avgPickupHours) })),
    flags: agg.flags.map((f) => ({ flag: f._id, count: f.count })),
    daily,
  };

  // Per-staff stats are admin only
  if (req.user.role === 'admin') {
    const map = {};
    agg.staffReceived.forEach((s) => (map[s._id] = { received: s.received, handedOver: 0, thirdPartyPickups: 0 }));
    agg.staffHandedOver.forEach((s) => {
      map[s._id] = { received: 0, ...(map[s._id] || {}), handedOver: s.handedOver, thirdPartyPickups: s.thirdParty };
    });
    const users = await User.find({ _id: { $in: Object.keys(map) } }).select('name');
    result.byStaff = users.map((u) => ({ staffId: u._id, name: u.name, ...map[u._id] }));
  }

  res.json(result);
});
