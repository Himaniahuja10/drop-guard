const { Worker } = require('bullmq');
const redis = require('../config/redis');
const Package = require('../models/Package');
const notifications = require('../services/notification.service');
const audit = require('../services/audit.service');
const { QUEUE_NAME } = require('./reminder.queue');

const PENDING = ['RECEIVED', 'NOTIFIED'];

async function processor(job) {
  const { packageId, n, total } = job.data;
  const pkg = await Package.findById(packageId).populate('recipient');

  // Package collected (or deleted) before this reminder fired -> do nothing
  if (!pkg || !PENDING.includes(pkg.status)) return { skipped: true };

  await notifications.notifyReminder(pkg, pkg.recipient, n, total);

  pkg.remindersSent = n;
  const escalate = n >= total && !pkg.flags.includes('OVERDUE');
  if (escalate) pkg.flags.push('OVERDUE'); // final reminder sent and still uncollected -> escalate
  await pkg.save();

  await audit.log(null, 'REMINDER_SENT', { entityType: 'Package', entityId: pkg._id, meta: { reminder: n, of: total } });
  if (escalate) await audit.log(null, 'PACKAGE_ESCALATED', { entityType: 'Package', entityId: pkg._id, meta: { reason: 'OVERDUE' } });

  return { sent: n };
}

exports.start = () => {
  // BullMQ workers need their own blocking connection
  const worker = new Worker(QUEUE_NAME, processor, { connection: redis.duplicate(), concurrency: 5 });
  worker.on('completed', (job, result) => result?.sent && console.log(`⏰ Reminder ${result.sent} sent for package ${job.data.packageId}`));
  worker.on('failed', (job, err) => console.error(`Reminder job failed (${job?.id}):`, err.message));
  console.log('Reminder worker started');
  return worker;
};
