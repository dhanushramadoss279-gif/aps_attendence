const express = require('express');
const { z } = require('zod');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Project = require('../models/Project');
const Setting = require('../models/Setting');
const AuditLog = require('../models/AuditLog');
const { allow } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { ah, badRequest, forbidden, notFound, isObjectId } = require('../utils/http');
const { objectId, dateKey, hhmm } = require('../utils/schemas');
const { normalizeEntry, summarize, emptySummary } = require('../utils/stats');
const { todayKey, isValidDateKey, dateKeyToDate, monthOf, daysBetween, isValidMonthKey, currentMonthKey } = require('../utils/time');
const { audit, pick } = require('../services/audit');
const { isManager, getAccessibleWorker } = require('../services/access');
const { findRecords, scopedWorkers, buildFilter } = require('../services/attendanceQuery');

const router = express.Router();
const AUDIT_FIELDS = ['workerId', 'projectId', 'dateKey', 'status', 'checkIn', 'checkOut', 'regularHours', 'overtimeHours', 'remarks'];
const STATUS = z.enum(['present', 'absent', 'half_day', 'leave', 'holiday']);

/** Can this user mark / correct attendance for this worker? */
function assertCanMark(user, worker) {
  if (isManager(user)) return;
  if (user.role === 'engineer' && String(worker.assignedEngineerId) === String(user._id)) return;
  throw forbidden(`You are not assigned to worker ${worker.name}`);
}

/* =====================================================================
 * Attendance sheet: workers + existing records for one date
 * ===================================================================== */
router.get(
  '/sheet',
  allow('owner', 'admin', 'engineer'),
  ah(async (req, res) => {
    const date = req.query.date || todayKey();
    if (!isValidDateKey(date)) throw badRequest('Invalid date');
    const { projectId, engineerId } = req.query;
    const filter = { role: 'worker', isActive: true };
    if (req.user.role === 'engineer') filter.assignedEngineerId = req.user._id;
    else if (engineerId && isObjectId(engineerId)) filter.assignedEngineerId = engineerId;
    if (projectId && isObjectId(projectId)) filter.assignedProjectIds = projectId;

    const workers = await User.find(filter)
      .select('name employeeId designation assignedEngineerId assignedProjectIds')
      .populate('assignedProjectIds', 'projectName projectCode status')
      .populate('assignedEngineerId', 'name')
      .sort({ name: 1 })
      .lean();
    const records = await Attendance.find({ dateKey: date, workerId: { $in: workers.map((w) => w._id) } })
      .populate('projectId', 'projectName projectCode')
      .populate('markedBy', 'name role')
      .lean();
    const byWorker = Object.fromEntries(records.map((r) => [String(r.workerId), r]));
    const settings = await Setting.get();
    const today = todayKey();
    const age = daysBetween(date, today);
    res.json({
      date,
      today,
      isFuture: date > today,
      canCorrect: isManager(req.user) || (age >= 0 && age <= settings.engineerEditWindowDays),
      settings: pick(settings, ['standardHours', 'halfDayMaxHours', 'halfDayCredit', 'maxOvertimeHours', 'engineerEditWindowDays']),
      rows: workers.map((w) => ({ worker: w, record: byWorker[String(w._id)] || null })),
    });
  })
);

/* =====================================================================
 * Bulk save attendance for one date (new records only)
 * ===================================================================== */
const entrySchema = z.object({
  workerId: objectId,
  projectId: objectId.optional(),
  status: STATUS,
  checkIn: hhmm,
  checkOut: hhmm,
  regularHours: z.coerce.number().min(0).max(24).optional().default(0),
  overtimeHours: z.coerce.number().min(0).max(24).optional().default(0),
  remarks: z.string().trim().max(500).optional().default(''),
});

router.post(
  '/bulk',
  allow('owner', 'admin', 'engineer'),
  validate(z.object({ date: dateKey, projectId: objectId.optional(), entries: z.array(entrySchema).min(1, 'Add at least one worker').max(500) })),
  ah(async (req, res) => {
    const { date, entries } = req.body;
    if (!isValidDateKey(date)) throw badRequest('Invalid date');
    if (date > todayKey()) throw badRequest('Attendance cannot be marked for a future date');

    const settings = await Setting.get();
    const ids = [...new Set(entries.map((e) => e.workerId))];
    if (ids.length !== entries.length) throw badRequest('Each worker can only appear once per save');
    const workers = await User.find({ _id: { $in: ids }, role: 'worker' }).lean();
    const workerMap = Object.fromEntries(workers.map((w) => [String(w._id), w]));
    const projectIds = [...new Set(entries.map((e) => e.projectId || req.body.projectId).filter(Boolean))];
    const projects = await Project.find({ _id: { $in: projectIds } }).lean();
    const projectMap = Object.fromEntries(projects.map((p) => [String(p._id), p]));

    const created = [];
    const skipped = [];
    for (const entry of entries) {
      const worker = workerMap[entry.workerId];
      const fail = (reason) => skipped.push({ workerId: entry.workerId, name: worker?.name, reason });
      if (!worker) { fail('Worker not found'); continue; }
      if (!worker.isActive) { fail('Worker is inactive'); continue; }
      try {
        assertCanMark(req.user, worker);
      } catch (e) {
        fail(e.message);
        continue;
      }
      const pid = entry.projectId || req.body.projectId || (worker.assignedProjectIds?.length === 1 ? String(worker.assignedProjectIds[0]) : null);
      if (!pid) { fail('Select a project/site for this worker'); continue; }
      const project = projectMap[pid] || (await Project.findById(pid).lean());
      if (!project) { fail('Project not found'); continue; }
      if (project.status === 'completed') { fail('Project is completed'); continue; }
      if (req.user.role === 'engineer' && !(worker.assignedProjectIds || []).some((p) => String(p) === pid)) {
        fail('Worker is not assigned to this project');
        continue;
      }
      const norm = normalizeEntry(entry, settings);
      if (norm.error) { fail(norm.error); continue; }
      try {
        const doc = await Attendance.create({
          ...norm.value,
          workerId: worker._id,
          engineerId: worker.assignedEngineerId || (req.user.role === 'engineer' ? req.user._id : null),
          projectId: project._id,
          attendanceDate: dateKeyToDate(date),
          dateKey: date,
          monthKey: monthOf(date),
          markedBy: req.user._id,
        });
        created.push(doc);
        await audit(req, { action: 'ATTENDANCE_CREATE', targetType: 'Attendance', targetId: doc._id, newValues: pick(doc.toObject(), AUDIT_FIELDS) });
      } catch (err) {
        if (err.code === 11000) fail('Attendance already recorded for this date – use Correct to change it');
        else throw err;
      }
    }
    res.status(created.length ? 201 : 200).json({
      message: `${created.length} saved${skipped.length ? `, ${skipped.length} skipped` : ''}`,
      created: created.length,
      skipped,
    });
  })
);

/* =====================================================================
 * Controlled correction (audit-logged, reason required)
 * ===================================================================== */
router.put(
  '/:id',
  allow('owner', 'admin', 'engineer'),
  validate(
    z.object({
      status: STATUS,
      projectId: objectId.optional(),
      checkIn: hhmm,
      checkOut: hhmm,
      regularHours: z.coerce.number().min(0).max(24).optional().default(0),
      overtimeHours: z.coerce.number().min(0).max(24).optional().default(0),
      remarks: z.string().trim().max(500).optional().default(''),
      reason: z.string().trim().min(3, 'A correction reason is required').max(300),
    })
  ),
  ah(async (req, res) => {
    if (!isObjectId(req.params.id)) throw badRequest('Invalid id');
    const record = await Attendance.findById(req.params.id);
    if (!record) throw notFound('Attendance record not found');
    const worker = await User.findById(record.workerId).lean();
    if (!worker) throw notFound('Worker not found');
    assertCanMark(req.user, worker);

    const settings = await Setting.get();
    if (req.user.role === 'engineer') {
      const age = daysBetween(record.dateKey, todayKey());
      if (age > settings.engineerEditWindowDays) {
        throw forbidden(`Engineers can only correct records within ${settings.engineerEditWindowDays} day(s). Ask an admin.`);
      }
    }
    const norm = normalizeEntry(req.body, settings);
    if (norm.error) throw badRequest(norm.error);
    if (req.body.projectId && req.body.projectId !== String(record.projectId)) {
      const project = await Project.findById(req.body.projectId).lean();
      if (!project) throw badRequest('Project not found');
      if (req.user.role === 'engineer' && !(worker.assignedProjectIds || []).some((p) => String(p) === req.body.projectId)) {
        throw forbidden('Worker is not assigned to this project');
      }
      record.projectId = project._id;
    }
    const before = pick(record.toObject(), AUDIT_FIELDS);
    Object.assign(record, norm.value);
    record.lastEditedBy = req.user._id;
    record.editCount += 1;
    await record.save(); // same document is updated, so totals can never double count
    await audit(req, {
      action: 'ATTENDANCE_UPDATE',
      targetType: 'Attendance',
      targetId: record._id,
      oldValues: before,
      newValues: pick(record.toObject(), AUDIT_FIELDS),
      reason: req.body.reason,
    });
    res.json({ record });
  })
);

router.delete(
  '/:id',
  allow('owner', 'admin'),
  validate(z.object({ reason: z.string().trim().min(3, 'A reason is required').max(300) })),
  ah(async (req, res) => {
    if (!isObjectId(req.params.id)) throw badRequest('Invalid id');
    const record = await Attendance.findById(req.params.id);
    if (!record) throw notFound('Attendance record not found');
    await record.deleteOne();
    await audit(req, {
      action: 'ATTENDANCE_DELETE',
      targetType: 'Attendance',
      targetId: record._id,
      oldValues: pick(record.toObject(), AUDIT_FIELDS),
      reason: req.body.reason,
    });
    res.json({ message: 'Attendance record removed' });
  })
);

/* =====================================================================
 * Read APIs (always scoped server-side)
 * ===================================================================== */
router.get(
  '/',
  ah(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const { filter } = await buildFilter(req.user, req.query);
    const [items, total] = await Promise.all([
      Attendance.find(filter)
        .sort({ dateKey: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('workerId', 'name employeeId designation')
        .populate('projectId', 'projectName projectCode')
        .populate('engineerId', 'name')
        .populate('markedBy', 'name role')
        .populate('lastEditedBy', 'name role')
        .lean(),
      Attendance.countDocuments(filter),
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

/** Per-worker summary for a period (defaults to current month) */
router.get(
  '/summary',
  ah(async (req, res) => {
    const q = { ...req.query };
    if (!q.date && !q.month && !q.year && !q.from && !q.to) q.month = currentMonthKey();
    const settings = await Setting.get();
    const [{ records, period }, workers] = await Promise.all([findRecords(req.user, q, { populate: false }), scopedWorkers(req.user, q)]);
    const byWorker = new Map();
    for (const r of records) {
      const k = String(r.workerId);
      if (!byWorker.has(k)) byWorker.set(k, []);
      byWorker.get(k).push(r);
    }
    const known = new Set(workers.map((w) => String(w._id)));
    // Workers with records but who are no longer in scope (e.g. transferred) are included for managers via records
    const missingIds = [...byWorker.keys()].filter((k) => !known.has(k));
    const extra = missingIds.length
      ? await User.find({ _id: { $in: missingIds } }).select('name employeeId designation assignedEngineerId isActive').populate('assignedEngineerId', 'name').lean()
      : [];
    const rows = [...workers, ...extra]
      .filter((w) => w.isActive || byWorker.has(String(w._id)))
      .map((w) => ({
        worker: { _id: w._id, name: w.name, employeeId: w.employeeId, designation: w.designation, engineer: w.assignedEngineerId?.name || null },
        summary: summarize(byWorker.get(String(w._id)) || [], settings),
      }));
    res.json({ period: period.label, rows, totals: summarize(records, settings), settings: { halfDayCredit: settings.halfDayCredit } });
  })
);

/** Daily calendar for one worker + month */
router.get(
  '/calendar',
  ah(async (req, res) => {
    const month = req.query.month || currentMonthKey();
    if (!isValidMonthKey(month)) throw badRequest('Invalid month');
    const workerId = req.user.role === 'worker' ? String(req.user._id) : req.query.workerId;
    if (!workerId) throw badRequest('workerId is required');
    const worker = await getAccessibleWorker(req.user, workerId);
    const settings = await Setting.get();
    const { records } = await findRecords(req.user, { workerId, month });
    res.json({
      month,
      worker: pick(worker, ['_id', 'name', 'employeeId', 'designation']),
      records,
      summary: summarize(records, settings),
    });
  })
);

/** 12-month history for a year (one worker, or everything in scope) */
router.get(
  '/monthly-history',
  ah(async (req, res) => {
    const year = req.query.year || currentMonthKey().slice(0, 4);
    if (!/^\d{4}$/.test(year)) throw badRequest('Invalid year');
    const q = { year, workerId: req.user.role === 'worker' ? String(req.user._id) : req.query.workerId, projectId: req.query.projectId, engineerId: req.query.engineerId };
    if (q.workerId) await getAccessibleWorker(req.user, q.workerId);
    const settings = await Setting.get();
    const { records } = await findRecords(req.user, q, { populate: false });
    const months = [];
    const nowMonth = currentMonthKey();
    for (let m = 1; m <= 12; m += 1) {
      const key = `${year}-${String(m).padStart(2, '0')}`;
      const list = records.filter((r) => r.monthKey === key);
      months.push({ month: key, isFuture: key > nowMonth, summary: list.length ? summarize(list, settings) : emptySummary() });
    }
    res.json({ year, months, totals: summarize(records, settings) });
  })
);

/** Audit trail for one attendance record */
router.get(
  '/:id/audit',
  allow('owner', 'admin', 'engineer'),
  ah(async (req, res) => {
    if (!isObjectId(req.params.id)) throw badRequest('Invalid id');
    const record = await Attendance.findById(req.params.id).lean();
    if (record) await getAccessibleWorker(req.user, String(record.workerId));
    else if (!isManager(req.user)) throw notFound();
    const items = await AuditLog.find({ targetType: 'Attendance', targetId: req.params.id })
      .sort({ timestamp: -1 })
      .populate('userId', 'name role')
      .lean();
    res.json({ items });
  })
);

module.exports = router;
