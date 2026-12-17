/**
 * End-to-end role test against a running API + an EMPTY MongoDB database.
 *
 *   1. Point MONGODB_URI at a throwaway database, e.g. mongodb://127.0.0.1:27017/siteattend_e2e
 *   2. Start the API:      npm start
 *   2b. With SMS_PROVIDER=console, write the API output to a file:  npm start > api.log 2>&1
 *   3. In another shell:   API_URL=http://localhost:5000 SETUP_TOKEN=<same as .env> OTP_LOG=api.log npm run test:e2e
 *      (OTP_LOG is the API's log file; the test reads the "[OTP] +91xxxxxx1234: 123456" lines from it)
 *
 * It creates an owner, admin, two engineers, workers and a project, then checks every
 * role's permissions, attendance saving, duplicate prevention, corrections + audit,
 * monthly separation (June vs July) and report exports.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');

const API = (process.env.API_URL || 'http://localhost:5000').replace(/\/$/, '');
const SETUP_TOKEN = process.env.SETUP_TOKEN;
if (!SETUP_TOKEN) {
  console.error('Set SETUP_TOKEN to the value in server/.env');
  process.exit(1);
}
const OTP_LOG = process.env.OTP_LOG;
if (!OTP_LOG || !fs.existsSync(OTP_LOG)) {
  console.error('Set OTP_LOG to the file the API output is written to (needs SMS_PROVIDER=console), e.g. npm start > api.log 2>&1');
  process.exit(1);
}

/** Text written to the API log since byte offset `from` (handles UTF-16 logs from PowerShell *>) */
function logSince(from) {
  const buf = fs.readFileSync(OTP_LOG);
  const utf16 = buf[0] === 0xff && buf[1] === 0xfe;
  return { size: buf.length, text: buf.subarray(from).toString(utf16 ? 'utf16le' : 'utf8').replace(/\0/g, '') };
}
const logSize = () => fs.statSync(OTP_LOG).size;
/** Wait briefly for an "[OTP] +91xxxxxxNNNN: 123456" line for this phone written after `from` */
async function otpFromLog(from, phone, waitMs = 3000) {
  const rx = new RegExp(`\\[OTP\\] \\+91xxxxxx${phone.slice(-4)}: (\\d{6})`, 'g');
  const until = Date.now() + waitMs;
  for (;;) {
    const found = [...logSince(from).text.matchAll(rx)].pop();
    if (found) return found[1];
    if (Date.now() > until) return null;
    await new Promise((r) => setTimeout(r, 150));
  }
}
// Unique demo mobiles: 98765000NN
const ph = (n) => `98765${String(n).padStart(5, '0')}`;

class Client {
  constructor(name) {
    this.name = name;
    this.cookie = '';
  }

  async req(method, path, body) {
    const res = await fetch(`${API}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.arrayBuffer();
    return { status: res.status, data, type };
  }

  get = (p) => this.req('GET', p);
  post = (p, b) => this.req('POST', p, b);
  put = (p, b) => this.req('PUT', p, b);
  patch = (p, b) => this.req('PATCH', p, b);
  del = (p, b) => this.req('DELETE', p, b);
}

const ok = (r, msg) => assert.ok(r.status < 300, `${msg}: ${r.status} ${JSON.stringify(r.data?.message || '')}`);
const denied = (r, msg) => assert.ok([401, 403].includes(r.status) || (r.status === 200 && r.data?.items?.length === 0), `${msg} should be denied, got ${r.status}`);
let step = 0;
const log = (m) => console.log(`  ✓ ${++step}. ${m}`);

(async () => {
  const pw = 'Passw0rd!';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const suffix = Date.now().toString(36).slice(-5);

  /* ---------- Owner setup ---------- */
  const owner = new Client('owner');
  const status = await owner.get('/auth/setup-status');
  assert.equal(status.data.setupRequired, true, 'Run against an empty database');
  assert.equal((await owner.post('/auth/setup', { setupToken: 'wrong', name: 'X', employeeId: 'X', username: 'xxx', phone: ph(90), password: pw })).status, 403);
  ok(await owner.post('/auth/setup', { setupToken: SETUP_TOKEN, name: 'Company Owner', employeeId: 'OWN001', username: 'owner', phone: ph(1), password: pw, companyName: 'APS Fabrication' }), 'owner setup');
  assert.equal((await new Client().post('/auth/setup', { setupToken: SETUP_TOKEN, name: 'Y', employeeId: 'Y', username: 'yyy', phone: ph(91), password: pw })).status, 403);
  log('Owner created once via secure setup; second setup refused');

  /* ---------- Owner creates admin ---------- */
  ok(await owner.post('/users', { name: 'Site Admin', employeeId: `ADM${suffix}`, username: 'admin1', phone: ph(2), password: pw, role: 'admin', mustChangePassword: false }), 'create admin');
  const admin = new Client('admin');
  ok(await admin.post('/auth/login', { username: 'admin1', password: pw }), 'admin login');
  assert.equal((await admin.post('/users', { name: 'Admin 2', employeeId: 'ADM2', username: 'admin2', phone: ph(92), password: pw, role: 'admin' })).status, 403);
  log('Owner can create admins; admin cannot create admins');

  /* ---------- Admin creates project, engineers, workers ---------- */
  const proj = await admin.post('/projects', { projectName: 'Anna Nagar Villa', projectCode: `ANV${suffix}`, siteAddress: 'Chennai' });
  ok(proj, 'create project');
  const projectId = proj.data.project._id;
  const e1 = await admin.post('/users', { name: 'Engineer One', employeeId: `ENG1${suffix}`, username: 'eng1', phone: ph(3), password: pw, role: 'engineer', assignedProjectIds: [projectId], mustChangePassword: false });
  const e2 = await admin.post('/users', { name: 'Engineer Two', employeeId: `ENG2${suffix}`, username: 'eng2', phone: ph(4), password: pw, role: 'engineer', assignedProjectIds: [projectId], mustChangePassword: false });
  ok(e1, 'eng1');
  ok(e2, 'eng2');
  const mk = (n, eng) =>
    admin.post('/users', { name: `Worker 00${n}`, employeeId: `W00${n}${suffix}`, username: `worker${n}`, phone: ph(10 + n), password: pw, role: 'worker', assignedEngineerId: eng, assignedProjectIds: [projectId], mustChangePassword: false });
  const w1 = (await mk(1, e1.data.user._id)).data.user;
  const w2 = (await mk(2, e1.data.user._id)).data.user;
  const w3 = (await mk(3, e1.data.user._id)).data.user;
  const w4 = (await mk(4, e2.data.user._id)).data.user;
  assert.equal((await admin.post('/users', { name: 'Dup', employeeId: `W001${suffix}`, username: 'dupe', phone: ph(99), password: pw, role: 'worker' })).status, 409);
  assert.equal(w1.phone, `+91${ph(11)}`, 'phone stored as +91 E.164');
  const dupPhone = await admin.post('/users', { name: 'Dup Phone', employeeId: `W009${suffix}`, username: 'dupephone', phone: `+91 ${ph(11).slice(0, 5)} ${ph(11).slice(5)}`, password: pw, role: 'worker' });
  assert.equal(dupPhone.status, 409, 'same mobile in another format is still a duplicate');
  assert.equal((await admin.post('/users', { name: 'No Phone', employeeId: `W010${suffix}`, username: 'nophone', password: pw, role: 'worker' })).status, 400, 'phone required');
  assert.equal((await admin.post('/users', { name: 'Bad Phone', employeeId: `W011${suffix}`, username: 'badphone', phone: '12345', password: pw, role: 'worker' })).status, 400, 'invalid phone');
  log('Admin created project, 2 engineers, 4 workers; duplicate employee ID / mobile and missing / invalid mobile rejected');

  /* ---------- Engineer ---------- */
  const eng1 = new Client('eng1');
  ok(await eng1.post('/auth/login', { username: 'eng1', password: pw }), 'eng1 login');
  const mine = await eng1.get('/users?role=worker');
  assert.equal(mine.data.items.length, 3, 'engineer sees only assigned workers');
  assert.equal((await eng1.post('/users', { name: 'X', employeeId: 'X1', username: 'x1', password: pw, role: 'worker' })).status, 403);
  denied(await eng1.get(`/users/${w4._id}`), 'engineer reading other engineer worker');
  denied(await eng1.get(`/attendance/calendar?workerId=${w4._id}`), 'engineer calendar other worker');
  log('Engineer sees only 3 assigned workers, cannot create users or read other engineers’ workers');

  const sheet = await eng1.get(`/attendance/sheet?date=${today}&projectId=${projectId}`);
  assert.equal(sheet.data.rows.length, 3);
  const save = await eng1.post('/attendance/bulk', {
    date: today,
    projectId,
    entries: [
      { workerId: w1._id, status: 'present', regularHours: 8, overtimeHours: 2 },
      { workerId: w2._id, status: 'present', regularHours: 8, overtimeHours: 1, checkIn: '08:00', checkOut: '17:00' },
      { workerId: w3._id, status: 'absent', regularHours: 8, overtimeHours: 3 },
      { workerId: w4._id, status: 'present', regularHours: 8 },
    ],
  });
  assert.equal(save.data.created, 3);
  assert.equal(save.data.skipped.length, 1, 'unassigned worker skipped');
  const dup = await eng1.post('/attendance/bulk', { date: today, projectId, entries: [{ workerId: w1._id, status: 'present', regularHours: 8 }] });
  assert.equal(dup.data.created, 0);
  assert.match(dup.data.skipped[0].reason, /already/i);
  const future = await eng1.post('/attendance/bulk', { date: '2099-01-01', projectId, entries: [{ workerId: w1._id, status: 'present', regularHours: 8 }] });
  assert.equal(future.status, 400);
  const tooMany = await eng1.post('/attendance/bulk', { date: today, projectId, entries: [{ workerId: w1._id, status: 'present', regularHours: 12 }] });
  assert.ok(tooMany.data.skipped?.length || tooMany.status === 400);
  log('Engineer saved 3 records; other engineer’s worker, duplicates, future dates and >standard hours rejected');

  let summary = (await eng1.get(`/attendance/summary?month=${today.slice(0, 7)}`)).data;
  const s1 = summary.rows.find((r) => r.worker._id === w1._id).summary;
  const s3 = summary.rows.find((r) => r.worker._id === w3._id).summary;
  assert.deepEqual([s1.presentDays, s1.regularHours, s1.overtimeHours, s1.totalHours], [1, 8, 2, 10]);
  assert.deepEqual([s3.absentDays, s3.regularHours, s3.overtimeHours], [1, 0, 0]);
  log('Monthly totals: regular and overtime stay separate; absent day carries no hours');

  /* ---------- Correction + audit ---------- */
  const rec = (await eng1.get(`/attendance?date=${today}&workerId=${w1._id}`)).data.items[0];
  assert.equal((await eng1.put(`/attendance/${rec._id}`, { status: 'present', regularHours: 8, overtimeHours: 3 })).status, 400, 'reason required');
  ok(await eng1.put(`/attendance/${rec._id}`, { status: 'present', regularHours: 8, overtimeHours: 3, reason: 'Stayed for slab casting' }), 'correction');
  summary = (await eng1.get(`/attendance/summary?month=${today.slice(0, 7)}`)).data;
  const s1b = summary.rows.find((r) => r.worker._id === w1._id).summary;
  assert.deepEqual([s1b.presentDays, s1b.overtimeHours], [1, 3], 'edit does not double count');
  const trail = (await admin.get(`/attendance/${rec._id}/audit`)).data.items;
  assert.ok(trail.some((a) => a.action === 'ATTENDANCE_UPDATE' && a.oldValues.overtimeHours === 2 && a.newValues.overtimeHours === 3));
  log('Correction requires a reason, updates in place (no double count) and is audit-logged with old/new values');

  /* ---------- Admin marks past months (June vs July separation) ---------- */
  const y = Number(today.slice(0, 4)) - 1;
  ok(await admin.post('/attendance/bulk', { date: `${y}-06-30`, projectId, entries: [{ workerId: w1._id, status: 'present', regularHours: 8, overtimeHours: 2 }, { workerId: w4._id, status: 'half_day', regularHours: 4 }] }), 'june');
  ok(await admin.post('/attendance/bulk', { date: `${y}-07-01`, projectId, entries: [{ workerId: w1._id, status: 'leave' }] }), 'july');
  const june = (await admin.get(`/attendance/summary?month=${y}-06&workerId=${w1._id}`)).data.totals;
  const july = (await admin.get(`/attendance/summary?month=${y}-07&workerId=${w1._id}`)).data.totals;
  assert.deepEqual([june.presentDays, june.regularHours, june.overtimeHours, june.leaveDays], [1, 8, 2, 0]);
  assert.deepEqual([july.presentDays, july.leaveDays, july.regularHours], [0, 1, 0]);
  const hist = (await admin.get(`/attendance/monthly-history?year=${y}&workerId=${w4._id}`)).data;
  assert.equal(hist.months.find((m) => m.month === `${y}-06`).summary.workingDays, 0.5, 'half-day credit');
  log('Admin can mark any worker; June and July are calculated independently; half day = 0.5 working day');

  /* ---------- Transfer ---------- */
  ok(await admin.post('/users/transfer', { workerIds: [w3._id], engineerId: e2.data.user._id, reason: 'Moved site' }), 'transfer');
  assert.equal((await eng1.get('/users?role=worker')).data.items.length, 2);
  const eng2 = new Client('eng2');
  ok(await eng2.post('/auth/login', { username: 'eng2', password: pw }), 'eng2 login');
  assert.equal((await eng2.get('/users?role=worker')).data.items.length, 2);
  log('Worker transferred between engineers; access follows the new assignment');

  /* ---------- Worker ---------- */
  const worker = new Client('worker');
  ok(await worker.post('/auth/login', { username: 'worker1', password: pw }), 'worker login');
  const wd = (await worker.get('/dashboard/worker')).data;
  assert.equal(wd.profile.employeeId, w1.employeeId);
  assert.equal(wd.todayRecord.status, 'present');
  const wl = (await worker.get(`/attendance?workerId=${w2._id}`)).data;
  assert.ok(wl.items.every((r) => r.workerId._id === w1._id), 'worker sees only own data');
  denied(await worker.get(`/attendance/calendar?workerId=${w2._id}`).then((r) => (r.data.worker?._id === w1._id ? { status: 403 } : r)), 'worker calendar other');
  assert.equal((await worker.post('/attendance/bulk', { date: today, entries: [{ workerId: w1._id, status: 'present' }] })).status, 403);
  assert.equal((await worker.put(`/attendance/${rec._id}`, { status: 'absent', reason: 'hack' })).status, 403);
  assert.equal((await worker.del(`/attendance/${rec._id}`, { reason: 'hack' })).status, 403);
  assert.equal((await worker.get('/users')).status, 403);
  assert.equal((await worker.get('/dashboard/admin')).status, 403);
  log('Worker sees only own attendance and cannot add, edit or delete');

  /* ---------- Mobile OTP password reset ---------- */
  const anon = new Client('anon');
  const GENERIC = 'If this number is registered, an OTP has been sent';
  const INVALID = 'OTP is invalid or expired';
  const unknownReq = await anon.post('/auth/otp/request', { phone: '9000000099' });
  assert.equal(unknownReq.status, 200);
  assert.equal(unknownReq.data.message, GENERIC, 'unregistered number gets the generic message');
  assert.equal((await anon.post('/auth/otp/request', { phone: '12345' })).status, 400, 'invalid number format');

  let mark = logSize();
  const w1Req = await anon.post('/auth/otp/request', { phone: `+91 ${ph(11)}` });
  assert.deepEqual([w1Req.status, w1Req.data], [unknownReq.status, unknownReq.data], 'registered number gets the identical response');
  assert.equal(JSON.stringify(w1Req.data).match(/\d{6}/), null, 'OTP never in the API response');
  const otp1 = await otpFromLog(mark, ph(11));
  assert.ok(otp1, 'OTP for worker1 printed by the console SMS provider');
  const newPw = 'NewPassw0rd!';
  const wrong1 = otp1 === '000000' ? '111111' : '000000';
  const bad = await anon.post('/auth/otp/verify', { phone: ph(11), otp: wrong1, newPassword: newPw });
  assert.deepEqual([bad.status, bad.data.message], [400, INVALID], 'wrong OTP fails');
  ok(await anon.post('/auth/otp/verify', { phone: `0${ph(11)}`, otp: otp1, newPassword: newPw }), 'verify OTP');
  assert.equal((await worker.get('/auth/me')).status, 401, 'existing sessions are logged out');
  assert.equal((await new Client().post('/auth/login', { username: 'worker1', password: pw })).status, 401, 'old password no longer works');
  ok(await worker.post('/auth/login', { username: 'worker1', password: newPw }), 'login with new password');
  const reused = await anon.post('/auth/otp/verify', { phone: ph(11), otp: otp1, newPassword: 'Another1pass' });
  assert.deepEqual([reused.status, reused.data.message], [400, INVALID], 'used OTP fails');
  const audits = (await owner.get(`/settings/audit-logs?action=PASSWORD_RESET_OTP&targetId=${w1._id}`)).data.items;
  assert.equal(audits.length, 1, 'PASSWORD_RESET_OTP audit entry');
  log('OTP reset: generic response, OTP only via SMS provider, wrong/used OTP fail, new password works, sessions revoked, audited');

  mark = logSize();
  ok(await anon.post('/auth/otp/request', { phone: ph(13) }), 'otp request worker3');
  const otp3 = await otpFromLog(mark, ph(13));
  assert.ok(otp3, 'OTP for worker3');
  const wrong3 = otp3 === '000000' ? '111111' : '000000';
  for (let i = 1; i <= 5; i += 1) {
    const r = await anon.post('/auth/otp/verify', { phone: ph(13), otp: wrong3, newPassword: newPw });
    assert.deepEqual([r.status, r.data.message], [400, INVALID], `wrong attempt ${i}`);
  }
  const locked = await anon.post('/auth/otp/verify', { phone: ph(13), otp: otp3, newPassword: newPw });
  assert.deepEqual([locked.status, locked.data.message], [400, INVALID], '6th attempt fails even with the right OTP');
  ok(await new Client().post('/auth/login', { username: 'worker3', password: pw }), 'worker3 password unchanged');
  mark = logSize();
  const resend = await anon.post('/auth/otp/request', { phone: ph(13) });
  assert.equal(resend.data.message, GENERIC);
  assert.equal(await otpFromLog(mark, ph(13), 1000), null, 'no resend within 60 seconds');
  log('OTP locked after 5 wrong attempts (6th fails even when correct); resend blocked for 60 s with the same generic reply');

  /* ---------- Dashboards + reports ---------- */
  ok(await admin.get('/dashboard/admin'), 'admin dashboard');
  assert.equal((await admin.get('/dashboard/owner')).status, 403);
  const od = (await owner.get('/dashboard/owner')).data;
  assert.equal(od.counts.workers, 4);
  assert.equal(od.monthlyAnalytics.length, 12);
  const mon = (await admin.get('/dashboard/monitoring')).data.items;
  assert.equal(mon.find((m) => m.engineer.username === 'eng1' || m.engineer.name === 'Engineer One').assignedWorkers, 2);
  for (const type of ['daily', 'monthly', 'yearly', 'engineer', 'project', 'overtime']) {
    const r = await owner.get(`/reports/${type}`);
    ok(r, `report ${type}`);
  }
  ok(await owner.get(`/reports/worker?workerId=${w1._id}`), 'worker report');
  for (const f of ['csv', 'xlsx', 'pdf']) {
    const r = await owner.get(`/reports/monthly?month=${y}-06&format=${f}`);
    ok(r, `export ${f}`);
    assert.ok(r.data.byteLength > 50);
  }
  assert.equal((await eng1.get('/reports/engineer')).status, 403);
  assert.equal((await worker.get('/reports/daily')).status, 403);
  log('Role dashboards, engineer monitoring, all 7 reports and PDF/Excel/CSV exports work');

  /* ---------- Security odds and ends ---------- */
  const noHeader = await fetch(`${API}/api/users`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: admin.cookie }, body: '{}' });
  assert.equal(noHeader.status, 403, 'CSRF header required');
  ok(await admin.patch(`/users/${w2._id}`, { isActive: false }), 'deactivate');
  const w2c = new Client();
  assert.equal((await w2c.post('/auth/login', { username: 'worker2', password: pw })).status, 401);
  ok(await worker.post('/auth/logout'), 'logout');
  log('CSRF header enforced; deactivated users cannot log in');

  console.log(`\nAll ${step} end-to-end checks passed.`);
})().catch((e) => {
  console.error('\nE2E FAILED:', e.message);
  process.exit(1);
});
