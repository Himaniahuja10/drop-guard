const Redis = require('ioredis');
const env = require('./env');

// maxRetriesPerRequest must be null for BullMQ (used in Day 2 for reminders)
const redis = new Redis(env.redisUrl, { maxRetriesPerRequest: null });

redis.on('connect', () => console.log('Redis connected'));
redis.on('error', (err) => console.error('Redis error:', err.message));

module.exports = redis;
