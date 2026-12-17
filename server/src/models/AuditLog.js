const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  action: { type: String, required: true, index: true }, // e.g. ATTENDANCE_CREATE, ATTENDANCE_UPDATE, USER_CREATE
  targetType: { type: String, default: '' }, // Attendance, User, Project, Settings
  targetId: { type: mongoose.Schema.Types.ObjectId, index: true },
  oldValues: { type: mongoose.Schema.Types.Mixed, default: null },
  newValues: { type: mongoose.Schema.Types.Mixed, default: null },
  reason: { type: String, default: '' },
  ip: String,
  timestamp: { type: Date, default: Date.now, index: true },
});

// Audit logs are append-only
auditLogSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete'], function blockMutation(next) {
  next(new Error('Audit logs are immutable'));
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
