const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { attendanceScope, mergeWorkerFilter, isManager } = require('./access');
const { isValidDateKey, isValidMonthKey } = require('../utils/time');
const { badRequest, isObjectId } = require('../utils/http');

const oid = (v) => new mongoose.Types.ObjectId(String(v));

/**
 * Parse period filters from a query string.
 * Supports: date=YYYY-MM-DD | month=YYYY-MM | year=YYYY | from=..&to=..
 */
function parsePeriod(q) {
  if (q.date) {
    if (!isValidDateKey(q.date)) throw badRequest('Invalid date');
    return { dateKey: q.date, label: q.date };
  }
  if (q.month) {
    if (!isValidMonthKey(q.month)) throw badRequest('Invalid month');
    return { monthKey: q.month, label: q.month };
  }
  if (q.year) {
    if (!/^\d{4}$/.test(q.year)) throw badRequest('Invalid year');
    return { dateKey: { $gte: `${q.year}-01-01`, $lte: `${q.year}-12-31` }, label: q.year };
  }
  if (q.from || q.to) {
    if ((q.from && !isValidDateKey(q.from)) || (q.to && !isValidDateKey(q.to))) throw badRequest('Invalid date range');
    const range = {};
    if (q.from) range.$gte = q.from;
    if (q.to) range.$lte = q.to;
    return { dateKey: range, label: `${q.from || '…'} to ${q.to || '…'}` };
  }
  return { label: 'All time' };
}

/**
 * Build a Mongo filter for attendance that is ALWAYS intersected with the caller's scope.
 */
async function buildFilter(user, q = {}) {
  const scope = await attendanceScope(user);
  if (q.workerId && !isObjectId(q.workerId)) throw badRequest('Invalid worker');
  let filter = mergeWorkerFilter(scope, q.workerId);

  // Engineer filter = workers currently assigned to that engineer
  if (q.engineerId && isManager(user)) {
    if (!isObjectId(q.engineerId)) throw badRequest('Invalid engineer');
    const ids = (await User.find({ role: 'worker', assignedEngineerId: q.engineerId }).select('_id').lean()).map((w) => w._id);
    const current = filter.workerId;
    if (!current) filter = { workerId: { $in: ids } };
    else if (current.$in) filter = { workerId: { $in: current.$in.filter((x) => ids.some((i) => String(i) === String(x))) } };
    else filter = { workerId: ids.some((i) => String(i) === String(current)) ? current : { $in: [] } };
  }
  const period = parsePeriod(q);
  if (period.dateKey) filter.dateKey = period.dateKey;
  if (period.monthKey) filter.monthKey = period.monthKey;
  if (q.projectId) {
    if (!isObjectId(q.projectId)) throw badRequest('Invalid project');
    filter.projectId = oid(q.projectId);
  }
  if (q.status) {
    if (!['present', 'absent', 'half_day', 'leave', 'holiday'].includes(q.status)) throw badRequest('Invalid status');
    filter.status = q.status;
  }
  return { filter, period };
}

async function findRecords(user, q, { populate = true } = {}) {
  const { filter, period } = await buildFilter(user, q);
  let query = Attendance.find(filter).sort({ dateKey: 1 });
  if (populate) {
    query = query
      .populate('workerId', 'name employeeId designation')
      .populate('projectId', 'projectName projectCode')
      .populate('engineerId', 'name employeeId')
      .populate('markedBy', 'name role');
  }
  return { records: await query.lean(), filter, period };
}

/** Workers in the caller's scope matching filters (used so unmarked workers still appear in reports) */
async function scopedWorkers(user, q = {}) {
  const filter = { role: 'worker' };
  if (user.role === 'engineer') filter.assignedEngineerId = user._id;
  else if (user.role === 'worker') filter._id = user._id;
  else if (q.engineerId && isObjectId(q.engineerId)) filter.assignedEngineerId = q.engineerId;
  if (q.workerId && isObjectId(q.workerId)) filter._id = user.role === 'worker' ? user._id : q.workerId;
  if (q.projectId && isObjectId(q.projectId)) filter.assignedProjectIds = q.projectId;
  return User.find(filter)
    .select('name employeeId designation assignedEngineerId assignedProjectIds isActive')
    .populate('assignedEngineerId', 'name employeeId')
    .populate('assignedProjectIds', 'projectName projectCode')
    .sort({ name: 1 })
    .lean();
}

module.exports = { parsePeriod, buildFilter, findRecords, scopedWorkers, oid };
