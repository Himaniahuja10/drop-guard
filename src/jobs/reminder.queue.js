const { Queue } = require('bullmq');
const redis = require('../config/redis');
const env = require('../config/env');

const QUEUE_NAME = 'package-reminders';
const queue = new Queue(QUEUE_NAME, { connection: redis });

const jobId = (pkgId, n) => `rem-${pkgId}-${n}`; // BullMQ ids cannot contain ":"

/** Schedules delayed reminder jobs (e.g. 24h, 48h, 72h) for a package. Returns how many were queued. */
exports.scheduleReminders = async (pkg) => {
  const delays = env.reminderDelaysMinutes;
  await Promise.all(
    delays.map((minutes, i) =>
      queue.add(
        'reminder',
        { packageId: String(pkg._id), n: i + 1, total: delays.length },
        {
          delay: minutes * 60 * 1000,
          jobId: jobId(pkg._id, i + 1),
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
          removeOnFail: 100,
        }
      )
    )
  );
  return delays.length;
};

/** Removes pending reminders once a package is collected. */
exports.cancelReminders = async (pkgId) => {
  for (let n = 1; n <= env.reminderDelaysMinutes.length; n++) {
    const job = await queue.getJob(jobId(pkgId, n));
    if (job) await job.remove().catch(() => {});
  }
};

exports.QUEUE_NAME = QUEUE_NAME;
