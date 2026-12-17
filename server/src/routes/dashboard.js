const express = require('express');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Project = require('../models/Project');
const Setting = require('../models/Setting');
const { allow } = require('../middleware/auth');
const { ah, badRequest } = require('../utils/http');
const { summarize, summarizeBy, summarizeGroups, round2 } = require('../utils/stats');
const { todayKey, currentMonthKey, monthDateKeys, isValidMonthKey } = require('../utils/time');
const { assignedWorkerIds } = require('../services/access');

const router = express.Router();

function todayBlock(records, activeWorkerCount) {
  const t = { present: 0, halfDay: 0, absent: 0, leave: 0, holiday: 0, overtimeHours: 0, regularHours: 0, marked: records.length };
  for (const r of records) {
    if (r.status === 'present') t.present += 1;
    if (r.status === 'half_day') t.halfDay += 1;
    if (r.status === 'absent') t.absent += 1;
    if (r.status === 'leave') t.leave += 1;
    if (r.status === 'holiday') t.holiday += 1;
    if (r.status === 'present' || r.status === 'half_day') {
      t.overtimeHours += r.overtimeHours || 0;
      t.regularHours += r.regularHours || 0;
    }
  }
  t.overtimeHours = round2(t.overtimeHours);
  t.regularHours = round2(t.regularHours);
  t.unmarked = Math.max(0, activeWorkerCount - records.length);
  return t;
}

function dailyTrend(records, monthKey, settings) {
  const byDay = summarizeBy(records, (r) => r.dateKey, settings);
  return monthDateKeys(monthKey, todayKey()).map((d) => {
    const s = byDay[d];
    return {
      date: d,
      day: Number(d.slice(8)),
      present: s ? s.presentDays + s.halfDays : 0,
      absent: s ? s.absentDays : 0,
      leave: s ? s.leaveDays : 0,
      regularHours: s ? s.regularHours : 0,
      overtimeHours: s ? s.overtimeHours : 0,
    };
  });
}

function statusBreakdown(s) {
  return [
    { status: 'present', label: 'Present', value: s.presentDays },
    { status: 'half_day', label: 'Half Day', value: s.halfDays },
    { status: 'absent', label: 'Absent', value: s.absentDays },
    { status: 'leave', label: 'Leave', value: s.leaveDays },
    { status: 'holiday', label: 'Holiday', value: s.holidays },
  ];
}

/** Per-engineer stats for monitoring */
async function engineerStats(monthKey, settings) {
  const today = todayKey();
  const engineers = await User.find({ role: 'engineer' }).select('name employeeId phone isActive assignedProjectIds lastLoginAt').populate('assignedProjectIds', 'projectName projectCode').sort({ name: 1 }).lean();
  const workers = await User.find({ role: 'worker', isActive: true, assignedEngineerId: { $ne: null } }).select('_id assignedEngineerId').lean();
  const workerToEng = Object.fromEntries(workers.map((w) => [String(w._id), String(w.assignedEngineerId)]));
  const [monthRecs, todayRecs, markedAgg] = await Promise.all([
    Attendance.find({ monthKey, workerId: { $in: workers.map((w) => w._id) } }).select('workerId status regularHours overtimeHours dateKey').lean(),
    Attendance.find({ dateKey: today, workerId: { $in: workers.map((w) => w._id) } }).select('workerId status overtimeHours regularHours').lean(),
    Attendance.aggregate([
      { $match: { monthKey } },
      { $group: { _id: '$markedBy', count: { $sum: 1 }, last: { $max: '$createdAt' }, days: { $addToSet: '$dateKey' } } },
    ]),
  ]);
  const markedMap = Object.fromEntries(markedAgg.map((m) => [String(m._id), m]));
  const monthBy = summarizeBy(monthRecs, (r) => workerToEng[String(r.workerId)], settings);
  return engineers.map((e) => {
    const id = String(e._id);
    const assigned = workers.filter((w) => String(w.assignedEngineerId) === id).length;
    const t = todayBlock(todayRecs.filter((r) => workerToEng[String(r.workerId)] === id), assigned);
    const m = monthBy[id] || summarize([], settings);
    const marked = markedMap[id];
    return {
      engineer: e,
      assignedWorkers: assigned,
      today: t,
      month: m,
      activity: { recordsMarked: marked?.count || 0, daysMarked: marked?.days?.length || 0, lastMarkedAt: marked?.last || null },
    };
  });
}

/* ---------- Admin + Owner ---------- */

async function managerDashboard(monthKey) {
  const settings = await Setting.get();
  const today = todayKey();
  const [engineers, workers, admins, activeProjects, todayRecs, monthRecs] = await Promise.all([
    User.countDocuments({ role: 'engineer', isActive: true }),
    User.countDocuments({ role: 'worker', isActive: true }),
    User.countDocuments({ role: 'admin', isActive: true }),
    Project.countDocuments({ status: 'active' }),
    Attendance.find({ dateKey: today }).select('status regularHours overtimeHours').lean(),
    Attendance.find({ monthKey }).select('status regularHours overtimeHours dateKey workerId projectId').lean(),
  ]);
  const month = summarize(monthRecs, settings);
  return {
    settings,
    monthRecs,
    payload: {
      today: today,
      month: monthKey,
      counts: { engineers, workers, admins, activeProjects },
      todayStats: todayBlock(todayRecs, workers),
      monthStats: month,
      dailyTrend: dailyTrend(monthRecs, monthKey, settings),
      statusBreakdown: statusBreakdown(month),
    },
  };
}

function monthParam(req) {
  const m = req.query.month || currentMonthKey();
  if (!isValidMonthKey(m)) throw badRequest('Invalid month');
  return m;
}

router.get(
  '/admin',
  allow('owner', 'admin'),
  ah(async (req, res) => {
    const { payload } = await managerDashboard(monthParam(req));
    res.json(payload);
  })
);

router.get(
  '/owner',
  allow('owner'),
  ah(async (req, res) => {
    const monthKey = monthParam(req);
    const { payload, settings, monthRecs } = await managerDashboard(monthKey);
    const year = monthKey.slice(0, 4);
    const [yearRecs, allTime, projects] = await Promise.all([
      Attendance.find({ dateKey: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } }).select('status regularHours overtimeHours monthKey').lean(),
      Attendance.aggregate([
        { $group: { _id: '$status', n: { $sum: 1 }, regularHours: { $sum: '$regularHours' }, overtimeHours: { $sum: '$overtimeHours' } } },
      ]),
      Project.find({}).select('projectName projectCode status').lean(),
    ]);
    const byMonth = summarizeBy(yearRecs, (r) => r.monthKey, settings);
    const monthly = [];
    for (let m = 1; m <= 12; m += 1) {
      const key = `${year}-${String(m).padStart(2, '0')}`;
      const s = byMonth[key] || summarize([], settings);
      monthly.push({ month: key, label: new Date(`${key}-01T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), ...s });
    }
    const byProject = summarizeBy(monthRecs, (r) => r.projectId, settings);
    const projectWise = projects
      .map((p) => ({ project: p, ...(byProject[String(p._id)] || summarize([], settings)) }))
      .filter((p) => p.totalRecords > 0 || p.project.status === 'active');
    const engineers = await engineerStats(monthKey, settings);
    res.json({
      ...payload,
      companyAllTime: summarizeGroups(allTime, settings),
      yearStats: summarize(yearRecs, settings),
      monthlyAnalytics: monthly,
      projectWise,
      engineerPerformance: engineers.map((e) => ({
        _id: e.engineer._id,
        name: e.engineer.name,
        isActive: e.engineer.isActive,
        assignedWorkers: e.assignedWorkers,
        presentToday: e.today.present + e.today.halfDay,
        unmarkedToday: e.today.unmarked,
        regularHours: e.month.regularHours,
        overtimeHours: e.month.overtimeHours,
        attendancePercentage: e.month.attendancePercentage,
        daysMarked: e.activity.daysMarked,
      })),
    });
  })
);

router.get(
  '/monitoring',
  allow('owner', 'admin'),
  ah(async (req, res) => {
    const settings = await Setting.get();
    const monthKey = monthParam(req);
    res.json({ month: monthKey, today: todayKey(), items: await engineerStats(monthKey, settings) });
  })
);

/* ---------- Engineer ---------- */

router.get(
  '/engineer',
  allow('engineer'),
  ah(async (req, res) => {
    const settings = await Setting.get();
    const monthKey = monthParam(req);
    const today = todayKey();
    const ids = await assignedWorkerIds(req.user._id);
    const activeIds = (await User.find({ _id: { $in: ids }, isActive: true }).select('_id').lean()).map((w) => w._id);
    const [todayRecs, monthRecs] = await Promise.all([
      Attendance.find({ dateKey: today, workerId: { $in: ids } }).select('status regularHours overtimeHours').lean(),
      Attendance.find({ monthKey, workerId: { $in: ids } }).select('status regularHours overtimeHours dateKey').lean(),
    ]);
    const month = summarize(monthRecs, settings);
    res.json({
      today,
      month: monthKey,
      counts: { assignedWorkers: activeIds.length, projects: (req.user.assignedProjectIds || []).length },
      todayStats: todayBlock(todayRecs, activeIds.length),
      monthStats: month,
      dailyTrend: dailyTrend(monthRecs, monthKey, settings),
      statusBreakdown: statusBreakdown(month),
    });
  })
);

/* ---------- Worker ---------- */

router.get(
  '/worker',
  allow('worker'),
  ah(async (req, res) => {
    const settings = await Setting.get();
    const monthKey = currentMonthKey();
    const today = todayKey();
    const me = await User.findById(req.user._id)
      .populate('assignedEngineerId', 'name employeeId phone')
      .populate('assignedProjectIds', 'projectName projectCode siteAddress');
    const monthRecs = await Attendance.find({ workerId: req.user._id, monthKey })
      .populate('projectId', 'projectName projectCode')
      .sort({ dateKey: -1 })
      .lean();
    res.json({
      today,
      month: monthKey,
      profile: me,
      todayRecord: monthRecs.find((r) => r.dateKey === today) || null,
      monthStats: summarize(monthRecs, settings),
      recent: monthRecs.slice(0, 7),
    });
  })
);

module.exports = router;
