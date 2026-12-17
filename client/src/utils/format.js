import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);
export const TZ = 'Asia/Kolkata';

export const todayIST = () => dayjs().tz(TZ).format('YYYY-MM-DD');
export const monthIST = () => dayjs().tz(TZ).format('YYYY-MM');
export const fmtDate = (k) => (k ? dayjs(k).format('DD MMM YYYY') : '—');
export const fmtDay = (k) => (k ? dayjs(k).format('ddd, DD MMM') : '—');
export const fmtMonth = (k) => (k ? dayjs(`${k}-01`).format('MMMM YYYY') : '—');
export const fmtDateTime = (d) => (d ? dayjs(d).tz(TZ).format('DD MMM YYYY, hh:mm A') : '—');
export const fmtNum = (n, d = 2) => {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? v.toLocaleString('en-IN') : v.toLocaleString('en-IN', { maximumFractionDigits: d });
};

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const STATUS = {
  present: { label: 'Present', short: 'P', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500', color: '#10B981' },
  half_day: { label: 'Half Day', short: 'H', cls: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-500', color: '#F59E0B' },
  absent: { label: 'Absent', short: 'A', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500', color: '#EF4444' },
  leave: { label: 'Leave', short: 'L', cls: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500', color: '#8B5CF6' },
  holiday: { label: 'Holiday', short: 'HO', cls: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500', color: '#0EA5E9' },
};
export const STATUS_KEYS = Object.keys(STATUS);

export const ROLE_LABEL = { owner: 'Owner', admin: 'Admin', engineer: 'Site Engineer', worker: 'Worker' };

/** Suggest regular/OT hours from check-in/out using the standard day length */
export function splitHours(checkIn, checkOut, standard = 8) {
  if (!checkIn || !checkOut) return null;
  const [h1, m1] = checkIn.split(':').map(Number);
  const [h2, m2] = checkOut.split(':').map(Number);
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins < 0) mins += 1440;
  const hours = Math.round((mins / 60) * 4) / 4; // quarter-hour precision
  return { regularHours: Math.min(hours, standard), overtimeHours: Math.max(0, Math.round((hours - standard) * 4) / 4) };
}

/* ---------- Indian mobile numbers (mirrors server/src/utils/phone.js) ---------- */
export const PHONE_ERROR = 'Enter a valid 10-digit Indian mobile number (starts with 6-9)';

/** "+91 98400 12345", "098400 12345", "9840012345" -> "+919840012345", otherwise null */
export function normalizePhone(input) {
  let d = String(input ?? '').trim().replace(/[\s\-().]/g, '');
  if (d.startsWith('+')) {
    if (!d.startsWith('+91')) return null;
    d = d.slice(3);
  } else if (d.startsWith('0091')) d = d.slice(4);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

/** "+919840012345" -> "+91 98400 12345" (other values shown as stored) */
export function fmtPhone(phone) {
  const n = normalizePhone(phone);
  return n ? `+91 ${n.slice(3, 8)} ${n.slice(8)}` : phone || '';
}
