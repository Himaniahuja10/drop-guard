const QRCode = require('qrcode');

// Payload format scanned at reception: PKG|<trackingId>|<code>
exports.buildPayload = (trackingId, code) => `PKG|${trackingId}|${code}`;

exports.parsePayload = (payload) => {
  const parts = String(payload || '').split('|');
  if (parts.length !== 3 || parts[0] !== 'PKG') return null;
  return { trackingId: parts[1], code: parts[2] };
};

const opts = { errorCorrectionLevel: 'M', margin: 2, width: 300 };

exports.toDataURL = (trackingId, code) => QRCode.toDataURL(exports.buildPayload(trackingId, code), opts);
exports.toBuffer = (trackingId, code) => QRCode.toBuffer(exports.buildPayload(trackingId, code), opts);
