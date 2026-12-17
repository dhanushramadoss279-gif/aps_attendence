const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const User = require('../models/User');
const Project = require('../models/Project');
const Attendance = require('../models/Attendance');
const { allow } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { ah, badRequest, forbidden, notFound, conflict, isObjectId } = require('../utils/http');
const { passwordSchema, objectId, phoneSchema } = require('../utils/schemas');
const { audit, pick } = require('../services/audit');

const router = express.Router();

// Which roles each role may create / manage
const MANAGEABLE = { owner: ['admin', 'engineer', 'worker'], admin: ['engineer', 'worker'] };
const canManageRole = (actor, role) => (MANAGEABLE[actor.role] || []).includes(role);

const AUDIT_FIELDS = ['name', 'employeeId', 'username', 'role', 'phone', 'email', 'designation', 'assignedEngineerId', 'assignedProjectIds', 'isActive'];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function validateAssignments({ role, assignedEngineerId, assignedProjectIds }) {
  if (role !== 'worker') {
    if (assignedEngineerId) throw badRequest('Only workers can be assigned to an engineer');
  } else if (assignedEngineerId) {
    const eng = await User.findOne({ _id: assignedEngineerId, role: 'engineer', isActive: true });
    if (!eng) throw badRequest('Assigned engineer not found or inactive');
  }
  if (assignedProjectIds?.length) {
    const count = await Project.countDocuments({ _id: { $in: assignedProjectIds } });
    if (count !== new Set(assignedProjectIds.map(String)).size) throw badRequest('One or more projects were not found');
  }
}

/* ---------- List ---------- */

router.get(
  '/',
  allow('owner', 'admin', 'engineer'),
  ah(async (req, res) => {
    const { role, search, engineerId, projectId, isActive } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const filter = {};

    if (req.user.role === 'engineer') {
      // Engineers only ever see their own assigned workers
      filter.role = 'worker';
      filter.assignedEngineerId = req.user._id;
    } else {
      if (role) {
        if (!['owner', 'admin', 'engineer', 'worker'].includes(role)) throw badRequest('Invalid role');
        if (req.user.role === 'admin' && ['owner', 'admin'].includes(role)) throw forbidden('Admins cannot view admin accounts');
        filter.role = role;
      } else if (req.user.role === 'admin') {
        filter.role = { $in: ['engineer', 'worker'] };
      }
      if (engineerId && isObjectId(engineerId)) filter.assignedEngineerId = engineerId;
      if (engineerId === 'unassigned') filter.assignedEngineerId = null;
    }
    if (projectId && isObjectId(projectId)) filter.assignedProjectIds = projectId;
    if (isActive === 'true' || isActive === 'false') filter.isActive = isActive === 'true';
    if (search) {
      const rx = new RegExp(escapeRegex(String(search).slice(0, 60)), 'i');
      filter.$or = [{ name: rx }, { employeeId: rx }, { username: rx }, { phone: rx }];
    }

    const [items, total] = await Promise.all([
      User.find(filter)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('assignedEngineerId', 'name employeeId')
        .populate('assignedProjectIds', 'projectName projectCode')
        .lean({ virtuals: false }),
      User.countDocuments(filter),
    ]);
    // lean() bypasses toJSON – strip secrets explicitly
    for (const u of items) {
      delete u.passwordHash;
      delete u.tokenVersion;
      delete u.__v;
    }

    // Worker counts for engineers
    if (filter.role === 'engineer') {
      const counts = await User.aggregate([
        { $match: { role: 'worker', isActive: true, assignedEngineerId: { $in: items.map((i) => i._id) } } },
        { $group: { _id: '$assignedEngineerId', n: { $sum: 1 } } },
      ]);
      const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
      for (const u of items) u.workerCount = map[String(u._id)] || 0;
    }
    res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

/* ---------- Read one ---------- */

router.get(
  '/:id',
  ah(async (req, res) => {
    if (!isObjectId(req.params.id)) throw badRequest('Invalid id');
    const user = await User.findById(req.params.id)
      .populate('assignedEngineerId', 'name employeeId phone')
      .populate('assignedProjectIds', 'projectName projectCode siteAddress');
    if (!user) throw notFound('User not found');
    const self = String(user._id) === String(req.user._id);
    const ok =
      self ||
      req.user.role === 'owner' ||
      (req.user.role === 'admin' && ['engineer', 'worker'].includes(user.role)) ||
      (req.user.role === 'engineer' && user.role === 'worker' && String(user.assignedEngineerId?._id) === String(req.user._id));
    if (!ok) throw forbidden();
    res.json({ user });
  })
);

/* ---------- Create ---------- */

const createSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(120),
  employeeId: z.string().trim().min(1, 'Employee ID is required').max(40),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,60}$/, 'Username: 3-60 characters (letters, numbers, . _ -)'),
  password: passwordSchema,
  role: z.enum(['admin', 'engineer', 'worker']),
  phone: phoneSchema,
  email: z.string().trim().email().max(120).optional().or(z.literal('')),
  designation: z.string().trim().max(80).optional().default(''),
  assignedEngineerId: objectId.nullable().optional(),
  assignedProjectIds: z.array(objectId).max(50).optional().default([]),
  mustChangePassword: z.boolean().optional().default(true),
});

router.post(
  '/',
  allow('owner', 'admin'),
  validate(createSchema),
  ah(async (req, res) => {
    const body = req.body;
    if (!canManageRole(req.user, body.role)) throw forbidden(`You cannot create ${body.role} accounts`);
    await validateAssignments(body);
    const user = await User.create({
      ...body,
      assignedEngineerId: body.role === 'worker' ? body.assignedEngineerId || null : null,
      passwordHash: await bcrypt.hash(body.password, 12),
      createdBy: req.user._id,
    });
    if (body.role === 'engineer' && body.assignedProjectIds.length) {
      await Project.updateMany({ _id: { $in: body.assignedProjectIds } }, { $addToSet: { assignedEngineers: user._id } });
    }
    await audit(req, { action: 'USER_CREATE', targetType: 'User', targetId: user._id, newValues: pick(user.toObject(), AUDIT_FIELDS) });
    res.status(201).json({ user });
  })
);

/* ---------- Update ---------- */

const updateSchema = createSchema
  .omit({ password: true, role: true, mustChangePassword: true })
  .partial()
  .extend({ isActive: z.boolean().optional() });

async function loadManageable(req, id) {
  if (!isObjectId(id)) throw badRequest('Invalid id');
  const target = await User.findById(id).select('+tokenVersion');
  if (!target) throw notFound('User not found');
  if (!canManageRole(req.user, target.role)) throw forbidden(`You cannot modify ${target.role} accounts`);
  return target;
}

router.patch(
  '/:id',
  allow('owner', 'admin'),
  validate(updateSchema),
  ah(async (req, res) => {
    const target = await loadManageable(req, req.params.id);
    const before = pick(target.toObject(), AUDIT_FIELDS);
    await validateAssignments({ role: target.role, ...req.body });
    Object.assign(target, req.body);
    if (req.body.isActive === false) target.tokenVersion += 1; // force logout
    if (target.role !== 'worker') target.assignedEngineerId = null;
    await target.save();
    if (target.role === 'engineer' && req.body.assignedProjectIds) {
      await Project.updateMany({ assignedEngineers: target._id, _id: { $nin: req.body.assignedProjectIds } }, { $pull: { assignedEngineers: target._id } });
      await Project.updateMany({ _id: { $in: req.body.assignedProjectIds } }, { $addToSet: { assignedEngineers: target._id } });
    }
    if (target.role === 'engineer' && req.body.isActive === false) {
      const n = await User.countDocuments({ role: 'worker', assignedEngineerId: target._id, isActive: true });
      if (n) {
        // Allowed, but tell the caller so workers can be transferred
        res.set('X-Warning', `${n} active workers are still assigned to this engineer`);
      }
    }
    await audit(req, {
      action: 'USER_UPDATE',
      targetType: 'User',
      targetId: target._id,
      oldValues: before,
      newValues: pick(target.toObject(), AUDIT_FIELDS),
    });
    res.json({ user: target });
  })
);

/* ---------- Admin password reset ---------- */

router.post(
  '/:id/reset-password',
  allow('owner', 'admin'),
  validate(z.object({ newPassword: passwordSchema })),
  ah(async (req, res) => {
    const target = await loadManageable(req, req.params.id);
    target.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    target.mustChangePassword = true; // user must pick their own password on next login
    target.tokenVersion += 1;
    await target.save();
    await audit(req, { action: 'PASSWORD_ADMIN_RESET', targetType: 'User', targetId: target._id });
    res.json({ message: 'Password reset. The user must change it at next login.' });
  })
);

/* ---------- Transfer workers between engineers ---------- */

router.post(
  '/transfer',
  allow('owner', 'admin'),
  validate(
    z.object({
      workerIds: z.array(objectId).min(1).max(500),
      engineerId: objectId.nullable(),
      projectIds: z.array(objectId).max(50).optional(),
      reason: z.string().trim().max(300).optional().default(''),
    })
  ),
  ah(async (req, res) => {
    const { workerIds, engineerId, projectIds, reason } = req.body;
    if (engineerId) {
      const eng = await User.findOne({ _id: engineerId, role: 'engineer', isActive: true });
      if (!eng) throw badRequest('Target engineer not found or inactive');
    }
    if (projectIds) await validateAssignments({ role: 'worker', assignedProjectIds: projectIds });
    const workers = await User.find({ _id: { $in: workerIds }, role: 'worker' });
    if (workers.length !== workerIds.length) throw badRequest('Some selected users are not workers');
    for (const w of workers) {
      const before = { assignedEngineerId: w.assignedEngineerId, assignedProjectIds: w.assignedProjectIds };
      w.assignedEngineerId = engineerId;
      if (projectIds) w.assignedProjectIds = projectIds;
      await w.save();
      await audit(req, {
        action: 'WORKER_TRANSFER',
        targetType: 'User',
        targetId: w._id,
        oldValues: before,
        newValues: { assignedEngineerId: w.assignedEngineerId, assignedProjectIds: w.assignedProjectIds },
        reason,
      });
    }
    res.json({ message: `${workers.length} worker(s) transferred`, count: workers.length });
  })
);

/* ---------- Delete (only accounts without history) ---------- */

router.delete(
  '/:id',
  allow('owner', 'admin'),
  ah(async (req, res) => {
    const target = await loadManageable(req, req.params.id);
    const hasHistory = await Attendance.exists({ $or: [{ workerId: target._id }, { markedBy: target._id }, { engineerId: target._id }] });
    if (hasHistory) throw conflict('This account has attendance history. Deactivate it instead to preserve records.');
    if (target.role === 'engineer' && (await User.exists({ assignedEngineerId: target._id }))) {
      throw conflict('Transfer this engineer’s workers before deleting the account.');
    }
    await Project.updateMany({ assignedEngineers: target._id }, { $pull: { assignedEngineers: target._id } });
    await target.deleteOne();
    await audit(req, { action: 'USER_DELETE', targetType: 'User', targetId: target._id, oldValues: pick(target.toObject(), AUDIT_FIELDS) });
    res.json({ message: 'User deleted' });
  })
);

module.exports = router;
