process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/unit';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit-test-secret-unit-test-secret-123456';

const test = require('node:test');
const assert = require('node:assert/strict');
const { summarize, summarizeGroups, normalizeEntry } = require('../src/utils/stats');
const time = require('../src/utils/time');
const { toCSV, toXLSX, toPDF } = require('../src/services/exporters');
const { mergeWorkerFilter } = require('../src/services/access');

const settings = { standardHours: 8, halfDayCredit: 0.5, halfDayMaxHours: 4, maxOvertimeHours: 8 };

test('summarize keeps regular and overtime separate and counts half days by rule', () => {
  const recs = [
    { status: 'present', regularHours: 8, overtimeHours: 2, dateKey: '2027-06-01' },
    { status: 'present', regularHours: 8, overtimeHours: 1, dateKey: '2027-06-02' },
    { status: 'half_day', regularHours: 4, overtimeHours: 0, dateKey: '2027-06-03' },
    { status: 'absent', regularHours: 0, overtimeHours: 0, dateKey: '2027-06-04' },
    { status: 'leave', regularHours: 0, overtimeHours: 0, dateKey: '2027-06-05' },
    { status: 'holiday', regularHours: 0, overtimeHours: 0, dateKey: '2027-06-06' },
  ];
  const s = summarize(recs, settings);
  assert.equal(s.presentDays, 2);
  assert.equal(s.halfDays, 1);
  assert.equal(s.absentDays, 1);
  assert.equal(s.leaveDays, 1);
  assert.equal(s.holidays, 1);
  assert.equal(s.workingDays, 2.5);
  assert.equal(s.regularHours, 20);
  assert.equal(s.overtimeHours, 3);
  assert.equal(s.totalHours, 23);
  // 2.5 worked / 5 non-holiday days
  assert.equal(s.attendancePercentage, 50);
});

test('summarizeGroups matches summarize', () => {
  const recs = [
    { status: 'present', regularHours: 8, overtimeHours: 2 },
    { status: 'present', regularHours: 7.5, overtimeHours: 0 },
    { status: 'half_day', regularHours: 4, overtimeHours: 1 },
    { status: 'absent', regularHours: 0, overtimeHours: 0 },
  ];
  const groups = [
    { _id: 'present', n: 2, regularHours: 15.5, overtimeHours: 2 },
    { _id: 'half_day', n: 1, regularHours: 4, overtimeHours: 1 },
    { _id: 'absent', n: 1, regularHours: 0, overtimeHours: 0 },
  ];
  assert.deepEqual(summarizeGroups(groups, settings), summarize(recs, settings));
});

test('half-day credit is configurable', () => {
  const s = summarize([{ status: 'half_day', regularHours: 4 }], { halfDayCredit: 0.75 });
  assert.equal(s.workingDays, 0.75);
});

test('normalizeEntry enforces hour rules', () => {
  assert.ok(normalizeEntry({ status: 'present', regularHours: 9, overtimeHours: 0 }, settings).error, 'regular > standard rejected');
  assert.ok(normalizeEntry({ status: 'half_day', regularHours: 5 }, settings).error, 'half day > max rejected');
  assert.ok(normalizeEntry({ status: 'present', regularHours: 8, overtimeHours: 9 }, settings).error, 'OT cap');
  assert.ok(normalizeEntry({ status: 'present', regularHours: -1 }, settings).error);
  const absent = normalizeEntry({ status: 'absent', regularHours: 8, overtimeHours: 2 }, settings).value;
  assert.equal(absent.regularHours, 0);
  assert.equal(absent.overtimeHours, 0);
  const ok = normalizeEntry({ status: 'present', regularHours: 8, overtimeHours: 2, remarks: ' ok ' }, settings).value;
  assert.deepEqual([ok.regularHours, ok.overtimeHours, ok.remarks], [8, 2, 'ok']);
});

test('Asia/Kolkata date handling', () => {
  // 2027-06-30 19:00 UTC is already 1 July 00:30 in India
  assert.equal(time.todayKey(new Date('2027-06-30T19:00:00Z')), '2027-07-01');
  assert.equal(time.currentMonthKey(new Date('2027-06-30T19:00:00Z')), '2027-07');
  assert.equal(time.todayKey(new Date('2027-06-30T18:00:00Z')), '2027-06-30');
  assert.equal(time.isValidDateKey('2027-02-29'), false);
  assert.equal(time.isValidDateKey('2028-02-29'), true);
  assert.equal(time.monthDateKeys('2027-06').length, 30);
  assert.equal(time.daysBetween('2027-06-28', '2027-07-01'), 3);
  assert.equal(time.minutesBetween('22:00', '06:00'), 480);
  assert.equal(time.weekStart('2027-06-03'), '2027-05-31');
});

test('engineer scope cannot be widened by a requested workerId', () => {
  const a = '64b000000000000000000001';
  const b = '64b000000000000000000002';
  const scope = { workerId: { $in: [a] } };
  assert.equal(String(mergeWorkerFilter(scope, a).workerId), a);
  assert.deepEqual(mergeWorkerFilter(scope, b).workerId, { $in: [] });
  const self = { workerId: a };
  assert.deepEqual(mergeWorkerFilter(self, b).workerId, { $in: [] });
});

const sampleReport = {
  type: 'monthly',
  title: 'Monthly Attendance Report',
  companyName: 'APS Fabrication',
  period: '2027-06',
  generatedAt: new Date().toISOString(),
  columns: [
    { key: 'worker', label: 'Worker' },
    { key: 'regularHours', label: 'Regular Hrs', type: 'number' },
  ],
  rows: [
    { worker: 'Ravi, "Mason"', regularHours: 176 },
    { worker: '=HYPERLINK("x")', regularHours: 8 },
  ],
  totals: summarize([{ status: 'present', regularHours: 8, overtimeHours: 1 }], settings),
};

test('CSV export escapes quotes and neutralises formulas', () => {
  const csv = toCSV(sampleReport);
  assert.ok(csv.includes('"Ravi, ""Mason"""'));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes('APS Fabrication'));
});

test('XLSX and PDF exports produce valid files', async () => {
  const x = Buffer.from(await toXLSX(sampleReport));
  assert.equal(x.slice(0, 2).toString(), 'PK');
  const p = await toPDF(sampleReport);
  assert.equal(p.slice(0, 5).toString(), '%PDF-');
});

/* ---------- Mobile OTP password reset ---------- */
const { normalizeIndianMobile, maskPhone } = require('../src/utils/phone');
const { phoneSchema } = require('../src/utils/schemas');
const otpSvc = require('../src/services/otp');
const { assertSmsConfig } = require('../src/services/sms');

test('phone normalisation accepts Indian mobiles in common formats and rejects others', () => {
  for (const ok of ['9840012345', '+91 98400 12345', '098400 12345', '91 9840012345', '0091-98400-12345', '(+91) 98400-12345', ' 9840012345 ']) {
    assert.equal(normalizeIndianMobile(ok), '+919840012345', ok);
  }
  for (const bad of ['5840012345', '984001234', '98400123456', '+1 9840012345', '+44 7700900123', 'abcdefghij', '', null, undefined, '04423456789']) {
    assert.equal(normalizeIndianMobile(bad), null, String(bad));
  }
  assert.equal(phoneSchema.safeParse('+91 98400 12345').data, '+919840012345');
  assert.equal(phoneSchema.safeParse('12345').success, false);
  assert.equal(maskPhone('+919840012345'), '+91xxxxxx2345');
});

const otpDeps = (users, sent) => {
  const stored = new Map();
  return {
    stored,
    findUser: async (phone) => users.find((u) => u.phone === phone && u.isActive) || null,
    storeOtp: async (user, fields) => {
      Object.assign(user, fields);
      stored.set(String(user._id), fields);
      return true;
    },
    send: (phone, otp) => sent.push({ phone, otp }),
  };
};

test('OTP request returns the same generic response for registered, unregistered and inactive numbers', async () => {
  const sent = [];
  const users = [
    { _id: 'u1', phone: '+919840012345', isActive: true },
    { _id: 'u2', phone: '+919840099999', isActive: false },
  ];
  const deps = otpDeps(users, sent);
  const known = await otpSvc.requestOtp('98400 12345', deps);
  const unknown = await otpSvc.requestOtp('9123456780', deps);
  const inactive = await otpSvc.requestOtp('9840099999', deps);
  assert.deepEqual(known, unknown);
  assert.deepEqual(known, inactive);
  assert.equal(known.message, 'If this number is registered, an OTP has been sent');
  assert.equal(sent.length, 1, 'only the active registered number receives an SMS');
  assert.match(sent[0].otp, /^\d{6}$/);
  const fields = deps.stored.get('u1');
  assert.notEqual(fields.otpHash, sent[0].otp, 'the OTP itself is never stored');
  assert.equal(fields.otpAttempts, 0);
  assert.equal(fields.otpExpires.getTime() - fields.otpSentAt.getTime(), 5 * 60 * 1000);
});

test('OTP hash is peppered, bound to the user, and compared safely', () => {
  const h = otpSvc.hashOtp('u1', '123456', 'secret-a');
  assert.match(h, /^[a-f0-9]{64}$/);
  assert.notEqual(h, otpSvc.hashOtp('u1', '123456', 'secret-b'), 'pepper from JWT_SECRET changes the hash');
  assert.notEqual(h, otpSvc.hashOtp('u2', '123456', 'secret-a'), 'hash is bound to the account');
  assert.equal(otpSvc.otpMatches('u1', '123456', h, 'secret-a'), true);
  assert.equal(otpSvc.otpMatches('u1', '123457', h, 'secret-a'), false);
  assert.equal(otpSvc.otpMatches('u1', '12345', h, 'secret-a'), false);
  assert.equal(otpSvc.otpMatches('u1', '123456', 'short', 'secret-a'), false);
  assert.equal(otpSvc.otpMatches('u1', '123456', undefined, 'secret-a'), false);
  for (let i = 0; i < 200; i += 1) assert.match(otpSvc.generateOtp(), /^\d{6}$/);
});

test('OTP resend waits 60 seconds and is capped at 5 per hour', async () => {
  const t0 = Date.parse('2027-01-01T10:00:00Z');
  const sent = [];
  const user = { _id: 'u1', phone: '+919840012345', isActive: true };
  const deps = otpDeps([user], sent);
  await otpSvc.requestOtp('9840012345', { ...deps, now: t0 });
  await otpSvc.requestOtp('9840012345', { ...deps, now: t0 + 30_000 });
  assert.equal(sent.length, 1, 'resend inside 60 s is silently refused');
  assert.equal(otpSvc.sendGate(user, t0 + 30_000).reason, 'cooldown');
  for (let i = 1; i <= 6; i += 1) await otpSvc.requestOtp('9840012345', { ...deps, now: t0 + i * 61_000 });
  assert.equal(sent.length, 5, 'at most 5 OTPs per hour');
  assert.equal(otpSvc.sendGate(user, t0 + 7 * 61_000).reason, 'hourly_limit');
  assert.equal(otpSvc.sendGate(user, t0 + 61 * 60_000 + 6 * 61_000).ok, true, 'allowed again after the hour');
});

test('OTP verify: expiry, attempt limit, single use, one message for every failure', async () => {
  const t0 = Date.parse('2027-01-01T10:00:00Z');
  const user = { _id: 'u1', phone: '+919840012345', isActive: true };
  const sent = [];
  await otpSvc.requestOtp('9840012345', { ...otpDeps([user], sent), now: t0 });
  const otp = sent[0].otp;
  const wrong = otp === '000000' ? '111111' : '000000';
  // In-memory version of the atomic DB steps used by the route
  const deps = (now) => ({
    now,
    reserveAttempt: async (phone, at) => {
      if (phone !== user.phone || !otpSvc.isVerifiable(user, at)) return null;
      user.otpAttempts += 1;
      return { ...user };
    },
    completeReset: async (u) => {
      if (user.otpHash !== u.otpHash) return false;
      delete user.otpHash;
      return true;
    },
  });
  const msg = 'OTP is invalid or expired';

  assert.equal(otpSvc.isVerifiable(user, t0 + 5 * 60_000), false, 'expired after 5 minutes');
  assert.deepEqual(await otpSvc.verifyOtp('9840012345', otp, deps(t0 + 5 * 60_000 + 1)), { ok: false, message: msg });
  assert.deepEqual(await otpSvc.verifyOtp('9123456780', otp, deps(t0)), { ok: false, message: msg }, 'unknown number');
  assert.deepEqual(await otpSvc.verifyOtp('9840012345', 'abc', deps(t0)), { ok: false, message: msg }, 'malformed OTP');

  for (let i = 0; i < 5; i += 1) assert.deepEqual(await otpSvc.verifyOtp('9840012345', wrong, deps(t0 + 1000)), { ok: false, message: msg });
  assert.equal(user.otpAttempts, 5);
  assert.equal((await otpSvc.verifyOtp('9840012345', otp, deps(t0 + 1000))).ok, false, 'correct OTP refused after 5 wrong attempts');

  // Fresh OTP: correct code works once, then is spent
  const sent2 = [];
  await otpSvc.requestOtp('9840012345', { ...otpDeps([user], sent2), now: t0 + 120_000 });
  const ok = await otpSvc.verifyOtp('+91 98400 12345', sent2[0].otp, deps(t0 + 121_000));
  assert.equal(ok.ok, true);
  assert.deepEqual(await otpSvc.verifyOtp('9840012345', sent2[0].otp, deps(t0 + 122_000)), { ok: false, message: msg }, 'used OTP');
});

test('SMS config: console is refused in production, providers need their keys', () => {
  const cfg = (provider, extra = {}) => ({ provider, msg91: { authKey: '', templateId: '', senderId: '' }, fast2sms: { apiKey: '', senderId: '', templateId: '' }, ...extra });
  assert.doesNotThrow(() => assertSmsConfig(cfg('console'), false));
  assert.throws(() => assertSmsConfig(cfg('console'), true), /not allowed when NODE_ENV=production/);
  assert.throws(() => assertSmsConfig(cfg('twilio'), false), /SMS_PROVIDER must be one of/);
  assert.throws(() => assertSmsConfig(cfg('msg91'), true), /MSG91_AUTH_KEY, MSG91_TEMPLATE_ID, MSG91_SENDER_ID/);
  assert.throws(() => assertSmsConfig(cfg('fast2sms'), true), /FAST2SMS_API_KEY/);
  assert.doesNotThrow(() => assertSmsConfig(cfg('msg91', { msg91: { authKey: 'k', templateId: 't', senderId: 'APSFAB' } }), true));
});
