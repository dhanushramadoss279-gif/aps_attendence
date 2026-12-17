const AuditLog = require('../models/AuditLog');

const pick = (obj, keys) => {
  if (!obj) return null;
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
};

async function audit(req, { action, targetType, targetId, oldValues = null, newValues = null, reason = '' }) {
  try {
    await AuditLog.create({
      userId: req.user?._id,
      action,
      targetType,
      targetId,
      oldValues,
      newValues,
      reason,
      ip: req.ip,
    });
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}

module.exports = { audit, pick };
