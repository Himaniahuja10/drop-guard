const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    package: { type: mongoose.Schema.Types.ObjectId, ref: 'Package', index: true },
    channel: { type: String, enum: ['EMAIL', 'SMS', 'APP'], required: true },
    type: { type: String, enum: ['RECEIVED', 'REMINDER', 'COLLECTED', 'ALERT'], required: true },
    to: String,
    subject: String,
    body: String, // pickup codes are masked before storing
    status: { type: String, enum: ['SENT', 'FAILED', 'SKIPPED'], required: true },
    previewUrl: String, // Ethereal preview link (dev)
    error: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
