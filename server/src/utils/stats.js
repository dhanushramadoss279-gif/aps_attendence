/**
 * Pure attendance calculations. Every total is derived from the stored
 * attendance records at query time – nothing is cached or hard-coded – so
 * editing a record can never cause double counting.
 */

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function emptySummary() {
  return {
    totalRecords: 0,
    presentDays: 0,
    absentDays: 0,
    halfDays: 0,
    leaveDays: 0,
    holidays: 0,
    workingDays: 0, // present + halfDays * halfDayCredit
    regularHours: 0,
    overtimeHours: 0,
    totalHours: 0, // regular + overtime
    attendancePercentage: 0,
  };
}

/**
 * @param {Array} records attendance records ({status, regularHours, overtimeHours, dateKey})
 * @param {{halfDayCredit:number}} settings
 */
function summarize(records, settings = {}) {
  const credit = settings.halfDayCredit ?? 0.5;
  const s = emptySummary();
  for (const r of records) {
    s.totalRecords += 1;
    switch (r.status) {
      case 'present':
        s.presentDays += 1;
        break;
      case 'absent':
        s.absentDays += 1;
        break;
      case 'half_day':
        s.halfDays += 1;
        break;
      case 'leave':
        s.leaveDays += 1;
        break;
      case 'holiday':
        s.holidays += 1;
        break;
      default:
        break;
    }
    // Hours only count on days the worker actually worked
    if (r.status === 'present' || r.status === 'half_day') {
      s.regularHours += Number(r.regularHours) || 0;
      s.overtimeHours += Number(r.overtimeHours) || 0;
    }
  }
  s.workingDays = round2(s.presentDays + s.halfDays * credit);
  s.regularHours = round2(s.regularHours);
  s.overtimeHours = round2(s.overtimeHours);
  s.totalHours = round2(s.regularHours + s.overtimeHours);
  const countable = s.totalRecords - s.holidays; // holidays are excluded from the denominator
  s.attendancePercentage = countable > 0 ? round2((s.workingDays / countable) * 100) : 0;
  return s;
}

/** Group records by a key function and summarize each group */
function summarizeBy(records, keyFn, settings) {
  const groups = new Map();
  for (const r of records) {
    const k = String(keyFn(r));
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const out = {};
  for (const [k, list] of groups) out[k] = summarize(list, settings);
  return out;
}

/**
 * Validate and normalise one attendance entry against company rules.
 * Returns { value } or { error }.
 */
function normalizeEntry(input, settings) {
  const std = settings.standardHours ?? 8;
  const halfMax = settings.halfDayMaxHours ?? std / 2;
  const maxOt = settings.maxOvertimeHours ?? 8;
  const status = input.status;
  let regularHours = Number(input.regularHours ?? 0);
  let overtimeHours = Number(input.overtimeHours ?? 0);

  if (!Number.isFinite(regularHours) || regularHours < 0) return { error: 'Regular hours must be a positive number' };
  if (!Number.isFinite(overtimeHours) || overtimeHours < 0) return { error: 'Overtime hours must be a positive number' };

  if (['absent', 'leave', 'holiday'].includes(status)) {
    // Non-working statuses never carry hours
    regularHours = 0;
    overtimeHours = 0;
  } else if (status === 'present') {
    if (regularHours > std) return { error: `Regular hours cannot exceed ${std}. Enter extra time as overtime.` };
  } else if (status === 'half_day') {
    if (regularHours > halfMax) return { error: `Half day regular hours cannot exceed ${halfMax}` };
  } else {
    return { error: 'Invalid attendance status' };
  }
  if (overtimeHours > maxOt) return { error: `Overtime cannot exceed ${maxOt} hours per day` };
  if (regularHours + overtimeHours > 24) return { error: 'Total hours cannot exceed 24' };

  return {
    value: {
      status,
      regularHours: round2(regularHours),
      overtimeHours: round2(overtimeHours),
      checkIn: input.checkIn || null,
      checkOut: input.checkOut || null,
      remarks: (input.remarks || '').trim(),
    },
  };
}

/**
 * Same result as summarize(), computed from Mongo $group output
 * ([{ _id: status, n, regularHours, overtimeHours }]) – used for very large ranges.
 */
function summarizeGroups(groups, settings = {}) {
  const pseudo = [];
  const s = emptySummary();
  for (const g of groups) {
    pseudo.push({ status: g._id, n: g.n, regularHours: g.regularHours, overtimeHours: g.overtimeHours });
  }
  const credit = settings.halfDayCredit ?? 0.5;
  for (const g of pseudo) {
    s.totalRecords += g.n;
    if (g.status === 'present') s.presentDays += g.n;
    if (g.status === 'absent') s.absentDays += g.n;
    if (g.status === 'half_day') s.halfDays += g.n;
    if (g.status === 'leave') s.leaveDays += g.n;
    if (g.status === 'holiday') s.holidays += g.n;
    if (g.status === 'present' || g.status === 'half_day') {
      s.regularHours += g.regularHours || 0;
      s.overtimeHours += g.overtimeHours || 0;
    }
  }
  s.workingDays = round2(s.presentDays + s.halfDays * credit);
  s.regularHours = round2(s.regularHours);
  s.overtimeHours = round2(s.overtimeHours);
  s.totalHours = round2(s.regularHours + s.overtimeHours);
  const countable = s.totalRecords - s.holidays;
  s.attendancePercentage = countable > 0 ? round2((s.workingDays / countable) * 100) : 0;
  return s;
}

module.exports = { summarizeGroups, summarize, summarizeBy, normalizeEntry, emptySummary, round2 };
