const ApiError = require('./ApiError');

// Throws 400 if any listed field is missing/blank
exports.requireFields = (body, fields) => {
  const missing = fields.filter((f) => body[f] === undefined || body[f] === null || String(body[f]).trim() === '');
  if (missing.length) throw new ApiError(400, `Missing required fields: ${missing.join(', ')}`);
};
