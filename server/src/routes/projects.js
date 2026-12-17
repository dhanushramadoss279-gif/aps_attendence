const express = require('express');
const { z } = require('zod');
const Project = require('../models/Project');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const { allow } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { ah, badRequest, notFound, conflict, forbidden, isObjectId } = require('../utils/http');
const { objectId } = require('../utils/schemas');
const { audit, pick } = require('../services/audit');
const { isManager, assignedWorkerIds } = require('../services/access');

const router = express.Router();
const FIELDS = ['projectName', 'projectCode', 'siteAddress', 'clientName', 'assignedEngineers', 'status', 'startDate', 'endDate'];

const schema = z.object({
  projectName: z.string().trim().min(2, 'Project name is required').max(150),
  projectCode: z.string().trim().min(1, 'Project code is required').max(30),
  siteAddress: z.string().trim().max(300).optional().default(''),
  clientName: z.string().trim().max(150).optional().default(''),
  assignedEngineers: z.array(objectId).max(100).optional().default([]),
  status: z.enum(['active', 'on_hold', 'completed']).optional().default('active'),
  startDate: z.coerce.date().nullable().optional(),
  endDate: z.coerce.date().nullable().optional(),
});

async function checkEngineers(ids) {
  if (!ids?.length) return;
  const n = await User.countDocuments({ _id: { $in: ids }, role: 'engineer' });
  if (n !== new Set(ids.map(String)).size) throw badRequest('One or more assigned engineers are invalid');
}

router.get(
  '/',
  ah(async (req, res) => {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.user.role === 'engineer') {
      // Projects the engineer is on, or where any of their workers are assigned
      const workers = await User.find({ assignedEngineerId: req.user._id, role: 'worker' }).select('assignedProjectIds').lean();
      const ids = workers.flatMap((w) => w.assignedProjectIds || []);
      filter.$or = [{ assignedEngineers: req.user._id }, { _id: { $in: ids } }];
    } else if (req.user.role === 'worker') {
      filter._id = { $in: req.user.assignedProjectIds || [] };
    }
    const items = await Project.find(filter).sort({ status: 1, projectName: 1 }).populate('assignedEngineers', 'name employeeId').lean();
    if (isManager(req.user)) {
      const counts = await User.aggregate([
        { $match: { role: 'worker', isActive: true } },
        { $unwind: '$assignedProjectIds' },
        { $group: { _id: '$assignedProjectIds', n: { $sum: 1 } } },
      ]);
      const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
      for (const p of items) p.workerCount = map[String(p._id)] || 0;
    }
    res.json({ items });
  })
);

router.get(
  '/:id',
  ah(async (req, res) => {
    if (!isObjectId(req.params.id)) throw badRequest('Invalid id');
    const project = await Project.findById(req.params.id).populate('assignedEngineers', 'name employeeId phone');
    if (!project) throw notFound('Project not found');
    if (!isManager(req.user)) {
      const mine =
        req.user.role === 'worker'
          ? (req.user.assignedProjectIds || []).some((p) => String(p) === String(project._id))
          : project.assignedEngineers.some((e) => String(e._id) === String(req.user._id)) ||
            (await User.exists({ _id: { $in: await assignedWorkerIds(req.user._id) }, assignedProjectIds: project._id }));
      if (!mine) throw forbidden();
    }
    res.json({ project });
  })
);

router.post(
  '/',
  allow('owner', 'admin'),
  validate(schema),
  ah(async (req, res) => {
    await checkEngineers(req.body.assignedEngineers);
    const project = await Project.create({ ...req.body, createdBy: req.user._id });
    if (req.body.assignedEngineers.length) {
      await User.updateMany({ _id: { $in: req.body.assignedEngineers } }, { $addToSet: { assignedProjectIds: project._id } });
    }
    await audit(req, { action: 'PROJECT_CREATE', targetType: 'Project', targetId: project._id, newValues: pick(project.toObject(), FIELDS) });
    res.status(201).json({ project });
  })
);

router.patch(
  '/:id',
  allow('owner', 'admin'),
  validate(schema.partial()),
  ah(async (req, res) => {
    if (!isObjectId(req.params.id)) throw badRequest('Invalid id');
    const project = await Project.findById(req.params.id);
    if (!project) throw notFound('Project not found');
    const before = pick(project.toObject(), FIELDS);
    if (req.body.assignedEngineers) {
      await checkEngineers(req.body.assignedEngineers);
      const removed = project.assignedEngineers.filter((e) => !req.body.assignedEngineers.includes(String(e)));
      await User.updateMany({ _id: { $in: removed }, role: 'engineer' }, { $pull: { assignedProjectIds: project._id } });
      await User.updateMany({ _id: { $in: req.body.assignedEngineers } }, { $addToSet: { assignedProjectIds: project._id } });
    }
    Object.assign(project, req.body);
    await project.save();
    await audit(req, { action: 'PROJECT_UPDATE', targetType: 'Project', targetId: project._id, oldValues: before, newValues: pick(project.toObject(), FIELDS) });
    res.json({ project });
  })
);

router.delete(
  '/:id',
  allow('owner', 'admin'),
  ah(async (req, res) => {
    if (!isObjectId(req.params.id)) throw badRequest('Invalid id');
    const project = await Project.findById(req.params.id);
    if (!project) throw notFound('Project not found');
    if (await Attendance.exists({ projectId: project._id })) {
      throw conflict('This project has attendance history. Mark it as completed instead of deleting it.');
    }
    await User.updateMany({ assignedProjectIds: project._id }, { $pull: { assignedProjectIds: project._id } });
    await project.deleteOne();
    await audit(req, { action: 'PROJECT_DELETE', targetType: 'Project', targetId: project._id, oldValues: pick(project.toObject(), FIELDS) });
    res.json({ message: 'Project deleted' });
  })
);

module.exports = router;
