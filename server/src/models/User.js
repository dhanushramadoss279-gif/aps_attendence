const mongoose = require('mongoose');

const ROLES = ['owner', 'admin', 'engineer', 'worker'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    employeeId: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    username: { type: String, required: true, trim: true, lowercase: true, maxlength: 60 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, index: true },
    // Indian mobile in E.164 (+91XXXXXXXXXX); normalised and validated by the API. Empty = no phone.
    phone: { type: String, trim: true, maxlength: 20, set: (v) => (v === '' || v === null ? undefined : v) },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    designation: { type: String, trim: true, maxlength: 80 }, // e.g. Mason, Carpenter, Welder
    assignedEngineerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    assignedProjectIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
    isActive: { type: Boolean, default: true, index: true },
    mustChangePassword: { type: Boolean, default: false },
    // Incremented on password change / deactivation so old JWTs stop working
    tokenVersion: { type: Number, default: 0 },
    // Mobile OTP password reset (only a peppered hash of the OTP is stored)
    otpHash: { type: String, select: false },
    otpExpires: { type: Date, select: false },
    otpAttempts: { type: Number, select: false },
    otpSentAt: { type: Date, select: false },
    otpSendLog: { type: [Date], select: false, default: undefined }, // send times in the last hour
    lastLoginAt: Date,
    failedLogins: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ employeeId: 1 }, { unique: true });
// Unique among accounts that have a phone. Partial (not sparse) so legacy '' values never collide.
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string', $gt: '' } } });

userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.passwordHash;
    delete ret.otpHash;
    delete ret.otpExpires;
    delete ret.otpAttempts;
    delete ret.otpSentAt;
    delete ret.otpSendLog;
    delete ret.failedLogins;
    delete ret.lockUntil;
    delete ret.tokenVersion;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
