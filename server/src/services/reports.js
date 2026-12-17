const Project = require('../models/Project');
const User = require('../models/User');
const Setting = require('../models/Setting');
const { summarize, summarizeBy } = require('../utils/stats');
const { findRecords, scopedWorkers, buildFilter } = require('./attendanceQuery');
const { isManager, getAccessibleWorker } = require('./access');
const { badRequest, forbidden } = require('../utils/http');
const { todayKey, currentMonthKey } = require('../utils/time');
const Attendance = require('../models/Attendance');

const STATUS_LABEL = { present: 'Present', absent: 'Absent', half_day: 'Half Day', leave: 'Leave', holiday: 'Holiday' };

const SUMMARY_COLS = [
  { key: 'presentDays', label: 'Present', type: 'number' },
  { key: 'halfDays', label: 'Half Days', type: 'number' },
  { key: 'absentDays', label: 'Absent', type: 'number' },
  { key: 'leaveDays', label: 'Leave', type: 'number' },
  { key: 'workingDays', label: 'Working Days', type: 'number' },
  { key: 'regularHours', label: 'Regular Hrs', type: 'number' },
  { key: 'overtimeHours', label: 'Overtime Hrs', type: 'number' },
  { key: 'totalHours', label: 'Total Hrs', type: 'number' },
  { key: 'attendancePercentage', label: 'Attendance %', type: 'number' },
];

const RECORD_COLS = [
  { key: 'date', label: 'Date' },
  { key: 'employeeId', label: 'Worker ID' },
  { key: 'worker', label: 'Worker Name' },
  { key: 'project', label: 'Project / Site' },
  { key: 'status', label: 'Status' },
  { key: 'checkIn', label: 'In' },
  { key: 'checkOut', label: 'Out' },
  { key: 'regularHours', label: 'Regular Hrs', type: 'number' },
  { key: 'overtimeHours', label: 'OT Hrs', type: 'number' },
  { key: 'totalHours', label: 'Total Hrs', type: 'number' },
  { key: 'markedBy', label: 'Marked By' },
  { key: 'remarks', label: 'Remarks' },
];

const recordRow = (r) => {
  const worked = r.status === 'present' || r.status === 'half_day';
  const reg = worked ? r.regularHours || 0 : 0;
  const ot = worked ? r.overtimeHours || 0 : 0;
  return {
    date: r.dateKey,
    employeeId: r.workerId?.employeeId || '',
    worker: r.workerId?.name || '',
    project: r.projectId ? `${r.projectId.projectName} (${r.projectId.projectCode})` : '',
    status: STATUS_LABEL[r.status] || r.status,
    checkIn: r.checkIn || '',
    checkOut: r.checkOut || '',
    regularHours: reg,
    overtimeHours: ot,
    totalHours: Math.round((reg + ot) * 100) / 100,
    markedBy: r.markedBy?.name || '',
    remarks: r.remarks || '',
  };
};

const TYPES = {
  daily: 'Daily Attendance Report',
  monthly: 'Monthly Attendance Report',
  yearly: 'Yearly Attendance Report',
  engineer: 'Site Engineer Report',
  project: 'Project-wise Attendance Report',
  worker: 'Worker-wise Attendance Report',
  overtime: 'Overtime Report',
};

const ALLOWED = {
  owner: Object.keys(TYPES),
  admin: Object.keys(TYPES),
  engineer: ['daily', 'monthly', 'yearly', 'project', 'worker', 'overtime'],
  worker: ['worker', 'monthly', 'yearly'],
};

async function workerSummaryRows(user, q, settings) {
  const [{ records }, workers] = await Promise.all([findRecords(user, q, { populate: false }), scopedWorkers(user, q)]);
  const by = summarizeBy(records, (r) => r.workerId, settings);
  const rows = workers
    .filter((w) => w.isActive || by[String(w._id)])
    .map((w) => ({
      employeeId: w.employeeId,
      worker: w.name,
      designation: w.designation || '',
      engineer: w.assignedEngineerId?.name || '',
      ...(by[String(w._id)] || summarize([], settings)),
    }));
  return { rows, totals: summarize(records, settings) };
}

/**
 * Build a report as { title, period, columns, rows, totals }.
 * All data access goes through the caller's scope.
 */
async function buildReport(user, type, query) {
  if (!TYPES[type]) throw badRequest('Unknown report type');
  if (!ALLOWED[user.role].includes(type)) throw forbidden('You cannot access this report');
  const settings = await Setting.get();
  const q = { ...query };
  if (user.role === 'worker') q.workerId = String(user._id);
  if (!isManager(user)) delete q.engineerId;
  const base = { type, title: TYPES[type], companyName: settings.companyName, companyAddress: settings.companyAddress, generatedAt: new Date().toISOString() };

  switch (type) {
    case 'daily': {
      q.date = q.date || todayKey();
      delete q.month; delete q.year; delete q.from; delete q.to;
      const { records } = await findRecords(user, q);
      return { ...base, period: q.date, columns: RECORD_COLS, rows: records.map(recordRow), totals: summarize(records, settings) };
    }
    case 'monthly': {
      q.month = q.month || currentMonthKey();
      const { rows, totals } = await workerSummaryRows(user, q, settings);
      return {
        ...base,
        period: q.month,
        columns: [{ key: 'employeeId', label: 'Worker ID' }, { key: 'worker', label: 'Worker Name' }, { key: 'designation', label: 'Trade' }, { key: 'engineer', label: 'Site Engineer' }, ...SUMMARY_COLS],
        rows,
        totals,
      };
    }
    case 'yearly': {
      q.year = q.year || currentMonthKey().slice(0, 4);
      delete q.month;
      const { rows, totals } = await workerSummaryRows(user, q, settings);
      return {
        ...base,
        period: q.year,
        columns: [{ key: 'employeeId', label: 'Worker ID' }, { key: 'worker', label: 'Worker Name' }, { key: 'designation', label: 'Trade' }, { key: 'engineer', label: 'Site Engineer' }, ...SUMMARY_COLS],
        rows,
        totals,
      };
    }
    case 'engineer': {
      if (!q.month && !q.year && !q.from && !q.to) q.month = currentMonthKey();
      const { records, period } = await findRecords(user, { ...q, engineerId: undefined }, { populate: false });
      const engFilter = { role: 'engineer' };
      if (q.engineerId) engFilter._id = q.engineerId;
      const engineers = await User.find(engFilter).sort({ name: 1 }).lean();
      const workers = await User.find({ role: 'worker' }).select('assignedEngineerId isActive').lean();
      const w2e = Object.fromEntries(workers.map((w) => [String(w._id), String(w.assignedEngineerId)]));
      const by = summarizeBy(records, (r) => w2e[String(r.workerId)], settings);
      const marked = summarizeBy(records, (r) => r.markedBy, settings);
      const rows = engineers.map((e) => ({
        employeeId: e.employeeId,
        engineer: e.name,
        assignedWorkers: workers.filter((w) => w.isActive && String(w.assignedEngineerId) === String(e._id)).length,
        recordsMarked: marked[String(e._id)]?.totalRecords || 0,
        ...(by[String(e._id)] || summarize([], settings)),
      }));
      return {
        ...base,
        period: period.label,
        columns: [
          { key: 'employeeId', label: 'Engineer ID' },
          { key: 'engineer', label: 'Site Engineer' },
          { key: 'assignedWorkers', label: 'Workers', type: 'number' },
          { key: 'recordsMarked', label: 'Records Marked', type: 'number' },
          ...SUMMARY_COLS,
        ],
        rows,
        totals: q.engineerId ? by[String(q.engineerId)] || summarize([], settings) : summarize(records, settings),
      };
    }
    case 'project': {
      if (!q.month && !q.year && !q.from && !q.to) q.month = currentMonthKey();
      const { records, period } = await findRecords(user, q, { populate: false });
      const by = summarizeBy(records, (r) => r.projectId, settings);
      const workerCount = {};
      for (const r of records) {
        const k = String(r.projectId);
        workerCount[k] = workerCount[k] || new Set();
        workerCount[k].add(String(r.workerId));
      }
      const pFilter = q.projectId ? { _id: q.projectId } : { _id: { $in: Object.keys(by) } };
      const projects = await Project.find(pFilter).sort({ projectName: 1 }).lean();
      const rows = projects.map((p) => ({
        projectCode: p.projectCode,
        project: p.projectName,
        site: p.siteAddress || '',
        workers: workerCount[String(p._id)]?.size || 0,
        ...(by[String(p._id)] || summarize([], settings)),
      }));
      return {
        ...base,
        period: period.label,
        columns: [{ key: 'projectCode', label: 'Code' }, { key: 'project', label: 'Project' }, { key: 'site', label: 'Site Address' }, { key: 'workers', label: 'Workers', type: 'number' }, ...SUMMARY_COLS],
        rows,
        totals: summarize(records, settings),
      };
    }
    case 'worker': {
      if (!q.workerId) throw badRequest('Select a worker');
      const worker = await getAccessibleWorker(user, q.workerId);
      if (!q.month && !q.year && !q.from && !q.to) q.month = currentMonthKey();
      const { records, period } = await findRecords(user, q);
      return {
        ...base,
        title: `${TYPES.worker} – ${worker.name} (${worker.employeeId})`,
        period: period.label,
        worker: { name: worker.name, employeeId: worker.employeeId, designation: worker.designation },
        columns: RECORD_COLS.filter((c) => !['employeeId', 'worker'].includes(c.key)),
        rows: records.map(recordRow),
        totals: summarize(records, settings),
      };
    }
    case 'overtime': {
      if (!q.month && !q.year && !q.from && !q.to && !q.date) q.month = currentMonthKey();
      const { filter, period } = await buildFilter(user, q);
      filter.overtimeHours = { $gt: 0 };
      filter.status = { $in: ['present', 'half_day'] };
      const records = await Attendance.find(filter)
        .sort({ dateKey: 1 })
        .populate('workerId', 'name employeeId')
        .populate('projectId', 'projectName projectCode')
        .populate('markedBy', 'name')
        .lean();
      return {
        ...base,
        period: period.label,
        columns: RECORD_COLS.filter((c) => !['checkIn', 'checkOut'].includes(c.key)),
        rows: records.map(recordRow),
        totals: summarize(records, settings),
      };
    }
    default:
      throw badRequest('Unknown report type');
  }
}

module.exports = { buildReport, TYPES, ALLOWED };
