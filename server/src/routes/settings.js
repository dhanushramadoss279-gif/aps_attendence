const express = require('express');
const { z } = require('zod');
const Setting = require('../models/Setting');
const AuditLog = require('../models/AuditLog');
const { allow } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { ah, isObjectId } = require('../utils/http');
const { audit } = require('../services/audit');

const router = express.Router();

// Everyone may read non-sensitive company settings (needed for hour rules in the UI)
router.get(
  '/',
  ah(async (_req, res) => {
    res.json({ settings: await Setting.get() });
  })
);

router.patch(
  '/',
  allow('owner', 'admin'),
  validate(
    z
      .object({
        companyName: z.string().trim().min(1).max(150),
        companyAddress: z.string().trim().max(300),
        standardHours: z.coerce.number().min(1).max(16),
        halfDayCredit: z.coerce.number().min(0).max(1),
        halfDayMaxHours: z.coerce.number().min(0).max(16),
        maxOvertimeHours: z.coerce.number().min(0).max(16),
        engineerEditWindowDays: z.coerce.number().int().min(0).max(31),
      })
      .partial()
  ),
  ah(async (req, res) => {
    const before = await Setting.get();
    const settings = await Setting.findOneAndUpdate({ key: 'global' }, req.body, { new: true, runValidators: true }).lean();
    await audit(req, { action: 'SETTINGS_UPDATE', targetType: 'Settings', oldValues: before, newValues: req.body });
    res.json({ settings });
  })
);

router.get(
  '/audit-logs',
  allow('owner', 'admin'),
  ah(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const filter = {};
    if (req.query.action) filter.action = String(req.query.action);
    if (req.query.userId && isObjectId(req.query.userId)) filter.userId = req.query.userId;
    if (req.query.targetId && isObjectId(req.query.targetId)) filter.targetId = req.query.targetId;
    const [items, total] = await Promise.all([
      AuditLog.find(filter).sort({ timestamp: -1 }).skip((page - 1) * limit).limit(limit).populate('userId', 'name role employeeId').lean(),
      AuditLog.countDocuments(filter),
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  })
);

module.exports = router;
