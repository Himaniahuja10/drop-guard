require('dotenv').config();

const env = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/package_management',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  codeSecret: process.env.CODE_SECRET,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  // Reminder schedule in MINUTES after intake. Default 24h, 48h, 72h. For a quick demo use 1,2,3
  reminderDelaysMinutes: (process.env.REMINDER_DELAYS_MINUTES || '1440,2880,4320').split(',').map((n) => Number(n.trim())).filter((n) => n > 0),
  // Real email over HTTPS (works on Render free plan, where SMTP ports are blocked)
  brevo: {
    key: process.env.BREVO_API_KEY,
    senderEmail: process.env.BREVO_SENDER_EMAIL, // must be a sender verified in Brevo
    senderName: process.env.BREVO_SENDER_NAME || 'Package Desk',
  },
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'Package Desk <no-reply@packagedesk.local>',
  },
};

['jwtSecret', 'codeSecret'].forEach((k) => {
  if (!env[k]) throw new Error(`Missing required env variable for "${k}". Check your .env file.`);
});

env.isProd = env.nodeEnv === 'production';
module.exports = env;
