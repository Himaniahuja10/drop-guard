// Fills the database with ~3 weeks of realistic demo data so analytics charts look alive.
// Safe to re-run: it removes its own previous demo data first (real data is untouched).
//   npm run seed:demo
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/User');
const Package = require('../src/models/Package');
const AuditLog = require('../src/models/AuditLog');
const { buildDemoData } = require('./demoData');

const EXTRA_RESIDENTS = [
  ['Rahul Mehta', 'A-102'], ['Neha Gupta', 'A-203'], ['Karan Singh', 'B-101'], ['Ananya Iyer', 'B-305'],
  ['Vikram Rao', 'C-104'], ['Sana Khan', 'C-210'], ['Rohan Das', 'D-402'], ['Ishita Jain', 'D-109'],
];

(async () => {
  await mongoose.connect(env.mongoUri);

  const staff = await User.find({ role: 'staff', isActive: true });
  if (!staff.length) {
    console.error('No staff accounts found. Run "npm run seed" first.');
    process.exit(1);
  }

  for (const [i, [name, unit]] of EXTRA_RESIDENTS.entries()) {
    const email = `resident${i + 1}@demo.com`;
    if (!(await User.findOne({ email }))) {
      await User.create({ name, email, unit, password: 'resident123', role: 'resident', phone: `90000001${String(i).padStart(2, '0')}` });
      console.log('Created resident', email);
    }
  }
  const residents = await User.find({ role: 'resident', isActive: true });
  const featured = residents.find((r) => r.email === 'aarav@demo.com');

  // Raw collection access: lets us backdate timestamps (and bypass the audit-log immutability hooks for demo rows only)
  const delP = await Package.collection.deleteMany({ isDemo: true });
  const delA = await AuditLog.collection.deleteMany({ isDemo: true });
  if (delP.deletedCount) console.log(`Removed ${delP.deletedCount} old demo packages and ${delA.deletedCount} audit entries`);

  const { packages, audits } = buildDemoData({ staff, residents, featured, newId: () => new mongoose.Types.ObjectId() });
  await Package.collection.insertMany(packages);
  await AuditLog.collection.insertMany(audits);

  const pending = packages.filter((p) => p.status !== 'COLLECTED').length;
  console.log(`\nInserted ${packages.length} packages (${pending} pending, ${packages.length - pending} collected) and ${audits.length} audit entries.`);
  console.log('Open Analytics as admin/staff to see the charts.');
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
