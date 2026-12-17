/**
 * Normalise phone numbers saved before OTP reset existed to +91XXXXXXXXXX.
 *   npm run migrate:phones            # dry run: shows what would change
 *   npm run migrate:phones -- --apply # writes the changes
 * Numbers that are not valid Indian mobiles, or would clash with another account, are reported and left as they are.
 */
const mongoose = require('mongoose');
const env = require('../config/env');
const { applyDnsServers } = require('../config/db');
const User = require('../models/User');
const { normalizeIndianMobile, isE164Indian, maskPhone } = require('../utils/phone');

(async () => {
  const apply = process.argv.includes('--apply');
  applyDnsServers();
  await mongoose.connect(env.mongoUri);
  console.log(`Database: ${mongoose.connection.name}${apply ? '' : ' (dry run, add -- --apply to write)'}`);

  const users = await User.find({ phone: { $exists: true } }).select('username phone').lean();
  const taken = new Set(users.filter((u) => isE164Indian(u.phone)).map((u) => u.phone));
  let changed = 0;
  for (const u of users) {
    if (u.phone === '' || isE164Indian(u.phone)) continue;
    const n = normalizeIndianMobile(u.phone);
    if (!n) {
      console.log(`  ! ${u.username}: "${maskPhone(u.phone)}" is not a valid Indian mobile; fix it in the app`);
      continue;
    }
    if (taken.has(n)) {
      console.log(`  ! ${u.username}: ${maskPhone(n)} is already used by another account; fix it in the app`);
      continue;
    }
    taken.add(n);
    changed += 1;
    console.log(`  ${apply ? '✓' : '-'} ${u.username}: -> ${maskPhone(n)}`);
    if (apply) await User.updateOne({ _id: u._id }, { $set: { phone: n } });
  }
  // Raw collection: the model's phone setter would turn '' in a query into "no phone"
  const empty = await User.collection.countDocuments({ phone: '' });
  if (apply && empty) await User.collection.updateMany({ phone: '' }, { $unset: { phone: '' } });
  console.log(`${changed} number(s) ${apply ? 'normalised' : 'to normalise'}; ${empty} empty value(s) ${apply ? 'cleared' : 'to clear'}`);
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
