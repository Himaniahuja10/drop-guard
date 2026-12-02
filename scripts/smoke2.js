// Day 2 checks (reminders queued, risk flags, analytics, audit logs). Server must be running:  npm run smoke2
const BASE = process.env.API || 'http://localhost:5000/api';

async function api(method, path, body, token) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
let failures = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label} ${extra}`);
  if (!ok) failures++;
};
const login = async (email, password) => (await api('POST', '/auth/login', { email, password })).data.token;

(async () => {
  const admin = await login('admin@demo.com', 'admin123');
  const staff = await login('staff2@demo.com', 'staff123');
  const resident = await login('priya@demo.com', 'resident123');
  const priya = (await api('GET', '/users/residents?search=B-204', null, staff)).data.residents[0];

  const created = await api('POST', '/packages', { recipientId: priya._id, courier: 'Flipkart', isHighValue: true }, staff);
  const pkg = created.data.package;
  check('High-value package recorded', created.status === 201, pkg.trackingId);
  check('Reminders scheduled in Redis', created.data.remindersScheduled > 0, `(${created.data.remindersScheduled} jobs)`);

  for (let i = 1; i <= 3; i++) {
    const r = await api('POST', '/packages/verify-pickup', { trackingId: pkg.trackingId, code: '000000' }, staff);
    check(`Wrong code attempt ${i} rejected`, r.status === 401, r.data.message);
  }
  const afterWrong = await api('GET', `/packages/${pkg._id}`, null, staff);
  check('MULTIPLE_FAILED_ATTEMPTS flag raised', afterWrong.data.package.flags.includes('MULTIPLE_FAILED_ATTEMPTS'));

  const qr = await api('POST', `/packages/${pkg._id}/pickup-qr`, null, resident);
  const third = await api(
    'POST',
    '/packages/verify-pickup',
    { trackingId: pkg.trackingId, code: qr.data.code, collectedByRecipient: false, collectedByName: 'Unknown Neighbour' },
    staff
  );
  check('Third-party pickup accepted', third.status === 200);
  const flags = third.data.package?.flags || [];
  check('THIRD_PARTY + HIGH_VALUE_THIRD_PARTY flags', flags.includes('THIRD_PARTY_PICKUP') && flags.includes('HIGH_VALUE_THIRD_PARTY'), JSON.stringify(flags));

  const risky = await api('GET', '/risk/flagged?severity=HIGH', null, staff);
  const found = risky.data.packages?.find((p) => p._id === pkg._id);
  check('Appears in high-risk list', !!found, found ? `(score ${found.riskScore}, ${found.severity})` : '');

  const an = await api('GET', '/analytics/overview', null, admin);
  check('Analytics overview', an.status === 200 && an.data.totals?.all > 0, `(total ${an.data.totals?.all}, pending ${an.data.totals?.pending}, avg pickup ${an.data.pickupTime?.avgHours}h)`);
  console.log('   Pending aging:', JSON.stringify(an.data.pendingAging));
  check('Per-staff stats for admin', Array.isArray(an.data.byStaff) && an.data.byStaff.length > 0, JSON.stringify(an.data.byStaff?.map((s) => `${s.name}: ${s.received} in / ${s.handedOver} out`)));
  const anStaff = await api('GET', '/analytics/overview', null, staff);
  check('Per-staff stats hidden from staff', anStaff.data.byStaff === undefined);

  const logs = await api('GET', '/audit-logs?action=PICKUP_FAILED', null, admin);
  check('Admin can read audit logs', logs.status === 200 && logs.data.total >= 3, `(${logs.data.total} failed pickups logged)`);
  const blocked = await api('GET', '/audit-logs', null, staff);
  check('Staff blocked from audit logs', blocked.status === 403);

  const staffList = await api('GET', '/users/staff', null, admin);
  check('Admin lists staff accounts', staffList.data.count >= 3, `(${staffList.data.count})`);

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll Day 2 checks passed 🎉');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error('Smoke test crashed:', e.message);
  process.exit(1);
});
