const env = require('./config/env');
const connectDB = require('./config/db');
const redis = require('./config/redis');
const app = require('./app');

(async () => {
  try {
    await connectDB();
    await redis.ping();
    require('./jobs/reminder.worker').start();
    app.listen(env.port, () => console.log(`Server running on http://localhost:${env.port}`));
  } catch (err) {
    console.error('Startup failed:', err.message);
    process.exit(1);
  }
})();
