/**
 * Seed demo data through the app's own REST API (validation, hashing and audit logs all apply).
 *
 * Usage (from siteattend/server, with the API running):
 *   npm run seed:demo
 *
 * Environment:
 *   API_URL         default http://localhost:5000
 *   SETUP_TOKEN     read from server/.env; used only when no owner exists yet
 *   OWNER_USERNAME  required when an owner already exists
 *   OWNER_PASSWORD  required when an owner already exists
 *
 * Safe to re-run: existing accounts, project codes, employee IDs and attendance are skipped.
 * Every demo account gets a unique demo mobile (+91 90000 000NN); existing demo users without one get it added.
 * DEMO ONLY: every demo account uses the password below. Deactivate or change them before real use.
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const API = (process.env.API_URL || 'http://localhost:5000').replace(/\/$/, '') + '/api';
const DEMO_PASSWORD = 'Demo@1234';
const TZ = 'Asia/Kolkata';
const DAYS = 10;

// Demo mobiles: +91 90000 00001, +91 90000 00002, ...
const demoPhone = (n) => `+9190000${String(n).padStart(5, '0')}`;

const OWNER = { name: 'Demo Owner', employeeId: 'OWN001', username: 'owner', companyName: 'APS Fabrication', phone: demoPhone(1) };
const ADMIN = { name: 'Demo Admin', employeeId: 'ADM001', username: 'admin1', designation: 'Administrator', phone: demoPhone(2) };
const PROJECTS = [
  { projectName: 'Anna Nagar Villa', projectCode: 'ANV-01', siteAddress: 'Anna Nagar, Chennai' },
  { projectName: 'OMR Office Facade', projectCode: 'OMR-02', siteAddress: 'Sholinganallur, Chennai' },
  { projectName: 'RS Puram Gate Works', projectCode: 'CBE-03', siteAddress: 'RS Puram, Coimbatore' },
];
const ENGINEERS = [
  { name: 'Karthik Raman', employeeId: 'ENG001', username: 'eng1', projects: ['ANV-01'], phone: demoPhone(3) },
  { name: 'Priya Sundar', employeeId: 'ENG002', username: 'eng2', projects: ['OMR-02', 'CBE-03'], phone: demoPhone(4) },
];
const WORKERS = [
  { name: 'Murugan Selvam', employeeId: 'W001', username: 'worker1', designation: 'Welder', engineer: 'eng1', project: 'ANV-01' },
  { name: 'Senthil Kumar', employeeId: 'W002', username: 'worker2', designation: 'Fitter', engineer: 'eng1', project: 'ANV-01' },
  { name: 'Arul Pandian', employeeId: 'W003', username: 'worker3', designation: 'Fabricator', engineer: 'eng1', project: 'ANV-01' },
  { name: 'Velu Chinnasamy', employeeId: 'W004', username: 'worker4', designation: 'Helper', engineer: 'eng1', project: 'ANV-01' },
  { name: 'Saravanan Raju', employeeId: 'W005', username: 'worker5', designation: 'Welder', engineer: 'eng2', project: 'OMR-02' },
  { name: 'Manikandan Perumal', employeeId: 'W006', username: 'worker6', designation: 'Painter', engineer: 'eng2', project: 'OMR-02' },
  { name: 'Balamurugan Ayyasamy', employeeId: 'W007', username: 'worker7', designation: 'Fabricator', engineer: 'eng2', project: 'OMR-02' },
  { name: 'Ganesan Muthu', employeeId: 'W008', username: 'worker8', designation: 'Helper', engineer: 'eng2', project: 'OMR-02' },
].map((w, i) => ({ ...w, phone: demoPhone(5 + i) }));

/* ---------- Minimal API client: CSRF header + cookie jar ---------- */
class Client {
  constructor(label) {
    this.label = label;
    this.cookies = {};
  }

  async req(method, url, body) {
    const cookie = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    let res;
    try {
      res = await fetch(API + url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new Error(`Cannot reach the API at ${API} (${e.cause?.code || e.message}). Is the server running?`);
    }
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
    for (const c of setCookies) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1).trim();
      if (value) this.cookies[name] = value;
      else delete this.cookies[name];
    }
    const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
    return { status: res.status, data };
  }

  async must(method, url, body, what) {
    const r = await this.req(method, url, body);
    if (r.status >= 300) {
      const details = r.data?.details?.map((d) => `${d.field}: ${d.message}`).join('; ');
      throw new Error(`${what || `${method} ${url}`} failed (${r.status}): ${r.data?.message || ''}${details ? ` [${details}]` : ''}`);
    }
    return r.data;
  }

  get = (u, w) => this.must('GET', u, undefined, w);
  post = (u, b, w) => this.must('POST', u, b, w);

  async login(username, password) {
    // One attempt only: repeated failures would lock the account
    await this.post('/auth/login', { username, password }, `Login as ${username}`);
  }
}

/* ---------- Helpers ---------- */
const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
function addDays(key, n) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const isSunday = (key) => new Date(`${key}T00:00:00Z`).getUTCDay() === 0;

/** Deterministic, realistic-looking attendance for worker #i on a given date */
function entryFor(i, key) {
  if (isSunday(key)) return { status: 'holiday', remarks: 'Sunday' };
  const day = Math.round(new Date(`${key}T00:00:00Z`).getTime() / 86400000);
  const h = (i * 7 + day * 13) % 20;
  if (h === 0) return { status: 'absent', remarks: 'Did not report' };
  if (h === 1) return { status: 'leave', remarks: 'Personal leave' };
  if (h === 2) return { status: 'half_day', regularHours: 4, checkIn: '09:00', checkOut: '13:00', remarks: 'Left after lunch' };
  if (h >= 3 && h <= 6) {
    const ot = (h % 3) + 1; // 1-3 hours
    return { status: 'present', regularHours: 8, overtimeHours: ot, checkIn: '09:00', checkOut: `${17 + ot}:00`, remarks: 'Overtime for site deadline' };
  }
  return { status: 'present', regularHours: 8, checkIn: '09:00', checkOut: '17:00' };
}

const counts = { owner: 0, admins: 0, projects: 0, engineers: 0, workers: 0, phonesAdded: 0, attendance: 0 };
const skips = [];
const skip = (msg) => {
  skips.push(msg);
  console.log(`  - skipped: ${msg}`);
};

/* ---------- Main ---------- */
async function main() {
  console.log(`Seeding demo data via ${API}\n`);
  const owner = new Client('owner');

  /* 1. Owner */
  const { setupRequired } = await owner.get('/auth/setup-status');
  if (setupRequired) {
    if (!process.env.SETUP_TOKEN) throw new Error('SETUP_TOKEN is not set in server/.env');
    await owner.post('/auth/setup', { setupToken: process.env.SETUP_TOKEN, ...OWNER, password: DEMO_PASSWORD }, 'Owner setup');
    counts.owner = 1;
    console.log(`✓ Owner created: ${OWNER.username}`);
  } else {
    const u = process.env.OWNER_USERNAME;
    const p = process.env.OWNER_PASSWORD;
    if (!u || !p) {
      throw new Error(
        'An owner account already exists. Set OWNER_USERNAME and OWNER_PASSWORD to that owner\'s login and run again ' +
          '(the script never resets passwords).'
      );
    }
    await owner.login(u, p);
    console.log(`✓ Logged in as existing owner: ${u}`);
  }

  /* Existing data, so re-runs skip instead of duplicating */
  const users = (await owner.get('/users?limit=500', 'List users')).items;
  const byUsername = new Map(users.map((x) => [x.username, x]));
  const byEmpId = new Map(users.map((x) => [x.employeeId, x]));
  const projects = (await owner.get('/projects', 'List projects')).items;
  const byCode = new Map(projects.map((x) => [x.projectCode, x]));

  const byPhone = new Map(users.filter((x) => x.phone).map((x) => [x.phone, x]));

  async function ensureUser(spec, role, extra, countKey) {
    const existing = byUsername.get(spec.username);
    if (existing) {
      if (existing.role !== role) {
        skip(`username ${spec.username} already used by a ${existing.role}; ${spec.name} not created`);
        return null;
      }
      skip(`${role} ${spec.username} already exists`);
      if (!existing.phone) await addPhone(existing, spec.phone);
      return existing;
    }
    const phoneOwner = byPhone.get(spec.phone);
    if (phoneOwner) {
      skip(`mobile ${spec.phone} already used by ${phoneOwner.username}; ${spec.name} not created`);
      return null;
    }
    const clash = byEmpId.get(spec.employeeId);
    if (clash) {
      skip(`employee ID ${spec.employeeId} already used by ${clash.username}; ${spec.name} not created`);
      return null;
    }
    const { user } = await owner.post(
      '/users',
      {
        name: spec.name,
        employeeId: spec.employeeId,
        username: spec.username,
        password: DEMO_PASSWORD,
        role,
        phone: spec.phone,
        designation: spec.designation || '',
        mustChangePassword: false,
        ...extra,
      },
      `Create ${role} ${spec.username}`
    );
    byUsername.set(user.username, user);
    byEmpId.set(user.employeeId, user);
    byPhone.set(user.phone, user);
    counts[countKey] += 1;
    console.log(`✓ ${role} created: ${user.name} (${user.username})`);
    return user;
  }

  async function addPhone(user, phone) {
    if (byPhone.has(phone)) {
      skip(`${user.username} has no mobile, but ${phone} is already used by ${byPhone.get(phone).username}`);
      return;
    }
    const r = await owner.req('PATCH', `/users/${user._id}`, { phone });
    if (r.status >= 300) {
      skip(`could not add mobile to ${user.username}: ${r.data?.message || r.status}`);
      return;
    }
    user.phone = r.data.user.phone;
    byPhone.set(user.phone, user);
    counts.phonesAdded += 1;
    console.log(`✓ mobile added to existing ${user.username}: ${user.phone}`);
  }

  /* 2a. Admin */
  await ensureUser(ADMIN, 'admin', {}, 'admins');

  /* 2b. Projects */
  for (const p of PROJECTS) {
    if (byCode.has(p.projectCode)) {
      skip(`project ${p.projectCode} already exists`);
      continue;
    }
    const { project } = await owner.post('/projects', p, `Create project ${p.projectCode}`);
    byCode.set(project.projectCode, project);
    counts.projects += 1;
    console.log(`✓ project created: ${project.projectName} (${project.projectCode})`);
  }
  const projectId = (code) => byCode.get(code)?._id;

  /* 2c. Engineers */
  const engineers = {};
  for (const e of ENGINEERS) {
    const ids = e.projects.map(projectId).filter(Boolean);
    engineers[e.username] = await ensureUser({ ...e, designation: 'Site Engineer' }, 'engineer', { assignedProjectIds: ids }, 'engineers');
  }

  /* 2d. Workers */
  const workers = [];
  for (const w of WORKERS) {
    const eng = engineers[w.engineer];
    const pid = projectId(w.project);
    const user = await ensureUser(
      w,
      'worker',
      { assignedEngineerId: eng?._id || null, assignedProjectIds: pid ? [pid] : [] },
      'workers'
    );
    if (user) workers.push({ ...w, index: WORKERS.indexOf(w), user, projectId: pid });
  }

  /* 3. Attendance: each engineer marks their own workers for the last DAYS days */
  const today = todayKey();
  const dates = Array.from({ length: DAYS }, (_, k) => addDays(today, k - (DAYS - 1)));
  console.log(`\nAttendance ${dates[0]} to ${today} (${TZ})`);

  for (const e of ENGINEERS) {
    const mine = workers.filter((w) => w.engineer === e.username);
    if (!mine.length) continue;
    const eng = new Client(e.username);
    try {
      await eng.login(e.username, DEMO_PASSWORD);
    } catch (err) {
      skip(`attendance for ${e.username}'s workers: ${err.message}`);
      continue;
    }
    for (const date of dates) {
      const sheet = await eng.get(`/attendance/sheet?date=${date}`, `Attendance sheet ${date}`);
      const has = new Set(sheet.rows.filter((r) => r.record).map((r) => String(r.worker._id)));
      const entries = [];
      for (const w of mine) {
        if (has.has(String(w.user._id))) {
          skip(`${date} ${w.employeeId} already has attendance`);
          continue;
        }
        entries.push({ workerId: String(w.user._id), projectId: w.projectId, ...entryFor(w.index, date) });
      }
      if (!entries.length) continue;
      const r = await eng.post('/attendance/bulk', { date, entries }, `Save attendance ${date} as ${e.username}`);
      counts.attendance += r.created;
      for (const s of r.skipped || []) skip(`${date} ${s.name || s.workerId}: ${s.reason}`);
      console.log(`✓ ${date} ${isSunday(date) ? '(Sun) ' : ''}${e.username}: ${r.message}`);
    }
    await eng.req('POST', '/auth/logout');
  }
  await owner.req('POST', '/auth/logout');

  /* Summary */
  console.log('\nCreated:');
  console.log(`  owner ${counts.owner}, admins ${counts.admins}, projects ${counts.projects}, engineers ${counts.engineers}, workers ${counts.workers}, mobiles added ${counts.phonesAdded}, attendance records ${counts.attendance}`);
  console.log(`  skipped items: ${skips.length}`);
  console.log(`\nDemo password for created accounts: ${DEMO_PASSWORD} (demo only: deactivate or change before real use)`);
}

main().catch((e) => {
  console.error(`\nSeed failed: ${e.message}`);
  process.exitCode = 1; // no process.exit(): lets open sockets close cleanly on Windows
});
