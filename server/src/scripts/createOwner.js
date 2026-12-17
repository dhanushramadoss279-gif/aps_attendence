/**
 * Secure CLI alternative to the /setup screen.
 * Usage: npm run create-owner -- --name "Owner Name" --employeeId OWN001 --username owner --phone 9840012345
 * The password is read from the OWNER_PASSWORD environment variable (never from argv/history).
 */
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../config/env');
const { applyDnsServers } = require('../config/db');
const User = require('../models/User');
const { normalizeIndianMobile, PHONE_ERROR } = require('../utils/phone');

const arg = (k) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

(async () => {
  const name = arg('name');
  const employeeId = arg('employeeId');
  const username = (arg('username') || '').toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!name || !employeeId || !username || !arg('phone') || !password) {
    console.error('Required: --name --employeeId --username --phone and OWNER_PASSWORD env var');
    process.exit(1);
  }
  const phone = normalizeIndianMobile(arg('phone'));
  if (!phone) {
    console.error(`--phone: ${PHONE_ERROR}`);
    process.exit(1);
  }
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    console.error('OWNER_PASSWORD must be 8+ characters with a letter and a number');
    process.exit(1);
  }
  applyDnsServers();
  await mongoose.connect(env.mongoUri);
  if (await User.exists({ role: 'owner' })) {
    console.error('An owner account already exists. Aborting.');
    process.exit(1);
  }
  await User.create({ name, employeeId, username, phone, role: 'owner', passwordHash: await bcrypt.hash(password, 12) });
  console.log(`Owner "${username}" created.`);
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
