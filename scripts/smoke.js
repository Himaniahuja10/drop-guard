// End-to-end check of the whole flow. Run with the server already running:  npm run smoke
const BASE = process.env.API || 'http://localhost:5000/api';

async function api(method, path, body, token) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

let failures = 0;
const check = (label, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label} ${extra}`);
  if (!ok) failures++;
};

(async () => {
  const staff = await api('POST', '/auth/login', { email: 'staff1@demo.com', password: 'staff123' });
  check('Staff login', staff.status === 200);
  const st = staff.data.token;

  const search = await api('GET', '/users/residents?search=A-101', null, st);
  const aarav = search.data.residents?.[0];
  check('Find resident A-101', !!aarav, aarav ? `(${aarav.name})` : '');

  const created = await api('POST', '/packages', { recipientId: aarav._id, courier: 'Amazon', isHighValue: true, storageLocation: 'Shelf A2' }, st);
  check('Record package', created.status === 201, created.data.package?.trackingId);
  const pkg = created.data.package;
  console.log('   Notifications:', JSON.stringify(created.data.notifications));
  check('Status moved to NOTIFIED', pkg.status === 'NOTIFIED');

  const resident = await api('POST', '/auth/login', { email: 'aarav@demo.com', password: 'resident123' });
  const rt = resident.data.token;
  const mine = await api('GET', '/packages', null, rt);
  check('Resident sees own packages', mine.data.packages?.some((p) => p._id === pkg._id));

  const qr = await api('POST', `/packages/${pkg._id}/pickup-qr`, null, rt);
  check('Resident generates QR (rotates code)', qr.status === 200 && !!qr.data.qrDataUrl);
  const code = qr.data.code;

  const oldCode = await api('POST', '/packages/verify-pickup', { trackingId: pkg.trackingId, code: created.data.devOnly.code }, st);
  check('Old code rejected after rotation', oldCode.status === 401, oldCode.data.message);

  const pending = await api('GET', '/packages/pending', null, st);
  check('Appears on pending dashboard', pending.data.packages?.some((p) => p._id === pkg._id), JSON.stringify(pending.data.summary));

  const resTry = await api('GET', '/packages/pending', null, rt);
  check('Resident blocked from staff dashboard', resTry.status === 403);

  const ok = await api('POST', '/packages/verify-pickup', { qrPayload: `PKG|${pkg.trackingId}|${code}` }, st);
  check('Pickup verified via QR payload', ok.status === 200 && ok.data.package?.status === 'COLLECTED');

  const again = await api('POST', '/packages/verify-pickup', { qrPayload: `PKG|${pkg.trackingId}|${code}` }, st);
  check('Second pickup attempt rejected', again.status === 400, again.data.message);

  const hist = await api('GET', `/packages/${pkg._id}/history`, null, st);
  check('History + audit trail', hist.data.timeline?.length >= 3, `(${hist.data.timeline?.length} events, ${hist.data.auditTrail?.length} audit entries)`);

  const inbox = await api('GET', '/notifications/mine', null, rt);
  check('Resident notification inbox', inbox.data.count >= 2, `(${inbox.data.count} messages)`);

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed 🎉');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error('Smoke test crashed:', e.message);
  process.exit(1);
});
