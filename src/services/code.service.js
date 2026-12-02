const crypto = require('crypto');
const env = require('../config/env');

exports.generateCode = () => String(crypto.randomInt(100000, 1000000)); // 6 digits

exports.generateTrackingId = () => {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
  return `PKG-${date}-${rand}`;
};

// HMAC so a leaked DB can't be used to brute-force codes without the secret
exports.hashCode = (trackingId, code) =>
  crypto.createHmac('sha256', env.codeSecret).update(`${trackingId}:${code}`).digest('hex');

exports.verifyCode = (trackingId, code, storedHash) => {
  if (!storedHash || !code) return false;
  const a = Buffer.from(exports.hashCode(trackingId, String(code)));
  const b = Buffer.from(storedHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
