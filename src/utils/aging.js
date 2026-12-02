const BUCKETS = [
  { label: '0-1 day', max: 24 },
  { label: '1-3 days', max: 72 },
  { label: '3-7 days', max: 168 },
  { label: '7+ days', max: Infinity },
];

exports.BUCKET_LABELS = BUCKETS.map((b) => b.label);

exports.ageHours = (date, now = Date.now()) => Math.round(((now - new Date(date).getTime()) / 36e5) * 10) / 10;

exports.bucketFor = (hours) => BUCKETS.find((b) => hours < b.max).label;
