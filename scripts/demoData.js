// Generates realistic demo packages + audit logs spread over the last few weeks.
// Pure function (no DB) so it can be tested; seed-demo.js inserts the result.
const crypto = require('crypto');

const H = 36e5;
const COURIERS = [['Amazon', 35], ['Flipkart', 25], ['Delhivery', 15], ['Myntra', 10], ['Blue Dart', 8], ['Swiggy / Zomato', 7]];
const THIRD_PARTY = ['Rohit (neighbour)', 'Sneha (roommate)', 'Family member', 'Security guard', 'Friend'];
const LOCATIONS = ['Shelf A1', 'Shelf A2', 'Shelf B1', 'Shelf B2', 'Locker 3', 'Locker 7'];
const DESCRIPTIONS = ['Small box', 'Medium box', 'Large box', 'Envelope', 'Grocery bag', 'Fragile - handle with care', undefined];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const pad = (n) => String(n).padStart(2, '0');

function weighted(list) {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [v, w] of list) if ((r -= w) <= 0) return v;
  return list[0][0];
}

// Most people collect within a day; a tail takes days
function pickupHours() {
  const r = Math.random();
  if (r < 0.7) return rand(1.5, 24);
  if (r < 0.92) return rand(24, 72);
  return rand(72, 200);
}

exports.buildDemoData = ({ staff, residents, featured, now = Date.now(), days = 21, newId }) => {
  const packages = [];
  const audits = [];
  const used = new Set();
  let featuredCount = 0;

  const makeTrackingId = (d) => {
    let id;
    do {
      id = `PKG-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    } while (used.has(id));
    used.add(id);
    return id;
  };

  const audit = (action, actor, entityId, at, meta) =>
    audits.push({
      _id: newId(), action, actor: actor._id, actorRole: actor.role || 'staff', entityType: 'Package',
      entityId: String(entityId), ip: '127.0.0.1', userAgent: 'demo-seed', meta, createdAt: at, isDemo: true,
    });

  for (let day = days; day >= 0; day--) {
    const midnight = new Date(now - day * 24 * H);
    midnight.setHours(0, 0, 0, 0);
    const weekend = [0, 6].includes(midnight.getDay());
    const count = weekend ? Math.floor(rand(1, 3)) : Math.floor(rand(3, 7));

    for (let i = 0; i < count; i++) {
      const receivedAt = new Date(midnight.getTime() + rand(9, 19) * H);
      if (receivedAt.getTime() > now - 0.5 * H) continue; // not in the future

      // A few packages are deliberately left uncollected so the pending dashboard has aging variety
      const forcePending = i === 0 && [0, 1, 2, 4, 9].includes(day);
      const recipient = forcePending && featured && featuredCount++ < 3 ? featured : pick(residents);
      const receivedBy = pick(staff);
      const handedOverBy = pick(staff);

      const pickupH = pickupHours();
      const collectedAt = new Date(receivedAt.getTime() + pickupH * H);
      const pending = forcePending || collectedAt.getTime() > now;

      const isHighValue = Math.random() < 0.12;
      const thirdParty = !pending && Math.random() < 0.1;
      const failedAttempts = pending ? (Math.random() < 0.05 ? 1 : 0) : Math.random() < 0.1 ? 1 + Math.floor(Math.random() * 3) : 0;
      const ageH = pending ? (now - receivedAt.getTime()) / H : pickupH;

      const flags = [];
      if (isHighValue) flags.push('HIGH_VALUE');
      if (failedAttempts >= 3) flags.push('MULTIPLE_FAILED_ATTEMPTS');
      if (thirdParty) flags.push('THIRD_PARTY_PICKUP', ...(isHighValue ? ['HIGH_VALUE_THIRD_PARTY'] : []));
      if (ageH > 72) flags.push('OVERDUE'); // all 3 reminders sent and still uncollected at that point

      const _id = newId();
      const trackingId = makeTrackingId(receivedAt);
      const courier = weighted(COURIERS);
      const notifiedAt = new Date(receivedAt.getTime() + 2 * 60 * 1000);
      const collectorName = thirdParty ? pick(THIRD_PARTY) : recipient.name;

      const history = [
        { status: 'RECEIVED', note: `Received at reception from ${courier}`, by: receivedBy._id, at: receivedAt },
        { status: 'NOTIFIED', note: 'Resident notified via EMAIL + SMS', at: notifiedAt },
      ];
      if (!pending) {
        history.push({ status: 'COLLECTED', note: thirdParty ? `Collected by someone else: ${collectorName}` : 'Collected by recipient', by: handedOverBy._id, at: collectedAt });
      }

      packages.push({
        _id, trackingId, recipient: recipient._id, receivedBy: receivedBy._id, courier,
        description: pick(DESCRIPTIONS), isHighValue, storageLocation: pick(LOCATIONS),
        status: pending ? 'NOTIFIED' : 'COLLECTED', history,
        codeHash: crypto.randomBytes(32).toString('hex'), // unknown code: resident taps "Show pickup QR" to get a fresh one
        failedAttempts, receivedAt, flags, remindersSent: Math.min(3, Math.floor(ageH / 24)),
        ...(pending ? {} : { collectedAt, handedOverBy: handedOverBy._id, collectedByName: collectorName, collectedByRecipient: !thirdParty }),
        createdAt: receivedAt, updatedAt: pending ? receivedAt : collectedAt, __v: 0, isDemo: true,
      });

      audit('PACKAGE_RECEIVED', receivedBy, _id, receivedAt, { trackingId, courier, isHighValue });
      for (let f = 0; f < failedAttempts; f++) {
        const t = new Date((pending ? receivedAt.getTime() + 2 * H : collectedAt.getTime() - (failedAttempts - f) * 60 * 1000));
        audit('PICKUP_FAILED', handedOverBy, _id, t, { attempts: f + 1 });
      }
      if (!pending) audit('PICKUP_VERIFIED', handedOverBy, _id, collectedAt, { byRecipient: !thirdParty, collectedByName: collectorName, method: Math.random() < 0.6 ? 'QR' : 'CODE' });
    }
  }
  return { packages, audits };
};
