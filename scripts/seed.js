const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/User');

(async () => {
  await mongoose.connect(env.mongoUri);
  const users = [
    { name: 'Admin', email: 'admin@demo.com', password: 'admin123', role: 'admin' },
    { name: 'Reception Ravi', email: 'staff1@demo.com', password: 'staff123', role: 'staff' },
    { name: 'Reception Sita', email: 'staff2@demo.com', password: 'staff123', role: 'staff' },
    { name: 'Aarav Sharma', email: 'aarav@demo.com', password: 'resident123', role: 'resident', unit: 'A-101', phone: '9000000001' },
    { name: 'Priya Verma', email: 'priya@demo.com', password: 'resident123', role: 'resident', unit: 'B-204', phone: '9000000002' },
  ];
  for (const u of users) {
    if (!(await User.findOne({ email: u.email }))) {
      await User.create(u);
      console.log('Created', u.email);
    }
  }
  await mongoose.disconnect();
})();
