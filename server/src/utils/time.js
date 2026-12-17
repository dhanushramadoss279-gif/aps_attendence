const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');

dayjs.extend(utc);
dayjs.extend(timezone);

const TZ = 'Asia/Kolkata';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Today's calendar date in Asia/Kolkata as 'YYYY-MM-DD' */
function todayKey(now = new Date()) {
  return dayjs(now).tz(TZ).format('YYYY-MM-DD');
}

/** Current month in Asia/Kolkata as 'YYYY-MM' */
function currentMonthKey(now = new Date()) {
  return dayjs(now).tz(TZ).format('YYYY-MM');
}

function isValidDateKey(s) {
  if (!DATE_RE.test(s || '')) return false;
  const d = dayjs.utc(s, 'YYYY-MM-DD');
  return d.isValid() && d.format('YYYY-MM-DD') === s;
}

function isValidMonthKey(s) {
  return MONTH_RE.test(s || '');
}

/** 'YYYY-MM-DD' -> Date at 00:00 UTC for storage */
function dateKeyToDate(key) {
  return new Date(`${key}T00:00:00.000Z`);
}

function monthOf(dateKey) {
  return dateKey.slice(0, 7);
}

/** Number of whole days between two date keys (b - a) */
function daysBetween(a, b) {
  return Math.round((dateKeyToDate(b) - dateKeyToDate(a)) / 86400000);
}

function daysInMonth(monthKey) {
  return dayjs.utc(`${monthKey}-01`).daysInMonth();
}

/** All date keys of a month, optionally capped at `until` (inclusive) */
function monthDateKeys(monthKey, until) {
  const n = daysInMonth(monthKey);
  const out = [];
  for (let i = 1; i <= n; i += 1) {
    const k = `${monthKey}-${String(i).padStart(2, '0')}`;
    if (until && k > until) break;
    out.push(k);
  }
  return out;
}

function addDays(dateKey, n) {
  return dayjs.utc(dateKey).add(n, 'day').format('YYYY-MM-DD');
}

/** Monday-based week start for a date key */
function weekStart(dateKey) {
  const d = dayjs.utc(dateKey);
  const dow = (d.day() + 6) % 7; // Mon=0
  return d.subtract(dow, 'day').format('YYYY-MM-DD');
}

/** Minutes between HH:mm strings (handles overnight shifts) */
function minutesBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return null;
  const [h1, m1] = checkIn.split(':').map(Number);
  const [h2, m2] = checkOut.split(':').map(Number);
  let diff = h2 * 60 + m2 - (h1 * 60 + m1);
  if (diff < 0) diff += 24 * 60;
  return diff;
}

module.exports = {
  TZ,
  dayjs,
  todayKey,
  currentMonthKey,
  isValidDateKey,
  isValidMonthKey,
  dateKeyToDate,
  monthOf,
  daysBetween,
  daysInMonth,
  monthDateKeys,
  addDays,
  weekStart,
  minutesBetween,
};
