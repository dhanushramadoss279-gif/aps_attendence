const mongoose = require('mongoose');

const STATUSES = ['present', 'absent', 'half_day', 'leave', 'holiday'];

const attendanceSchema = new mongoose.Schema(
  {
    workerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Engineer responsible for the worker on that day (kept even if the worker is transferred later)
    engineerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    // Calendar date in Asia/Kolkata, stored as 00:00 UTC of that calendar day
    attendanceDate: { type: Date, required: true },
    // 'YYYY-MM-DD' and 'YYYY-MM' (Asia/Kolkata) – make month/day queries exact and index-friendly
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    monthKey: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    status: { type: String, enum: STATUSES, required: true },
    checkIn: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, default: null },
    checkOut: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, default: null },
    regularHours: { type: Number, min: 0, max: 24, default: 0 },
    overtimeHours: { type: Number, min: 0, max: 24, default: 0 },
    remarks: { type: String, trim: true, maxlength: 500, default: '' },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lastEditedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    editCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Required: one record per worker + project + date
attendanceSchema.index({ workerId: 1, projectId: 1, dateKey: 1 }, { unique: true });
// One record per worker per day across all projects, so a day can never be counted twice
attendanceSchema.index({ workerId: 1, dateKey: 1 }, { unique: true, name: 'one_record_per_worker_per_day' });
attendanceSchema.index({ monthKey: 1, workerId: 1 });
attendanceSchema.index({ dateKey: 1 });
attendanceSchema.index({ engineerId: 1, monthKey: 1 });
attendanceSchema.index({ projectId: 1, monthKey: 1 });

attendanceSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Attendance', attendanceSchema);
module.exports.STATUSES = STATUSES;
