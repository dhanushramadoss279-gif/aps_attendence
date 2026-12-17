const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const env = require('../config/env');
const User = require('../models/User');
const Setting = require('../models/Setting');
const { validate } = require('../middleware/validate');
const { requireAuth, issueToken, clearToken } = require('../middleware/auth');
const { ah, unauthorized, badRequest, forbidden } = require('../utils/http');
const { audit } = require('../services/audit');
const { passwordSchema, phoneSchema } = require('../utils/schemas');
const { sendOtp } = require('../services/sms');
const { requestOtp, verifyOtp, OTP_RULES, OTP_MESSAGES } = require('../services/otp');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again in 15 minutes.' },
});
const sensitiveLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
// Per-IP limits for OTP reset (per-phone limits are enforced in services/otp.js)
const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many OTP requests from this network. Please try again later.' },
});
const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again later.' },
});

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
// Dummy hash so unknown usernames take the same time as wrong passwords
const DUMMY_HASH = bcrypt.hashSync('timing-safe-dummy-password', 12);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/* ---------- First-run owner setup ---------- */

router.get(
  '/setup-status',
  ah(async (_req, res) => {
    const ownerExists = await User.exists({ role: 'owner' });
    res.json({ setupRequired: !ownerExists });
  })
);

router.post(
  '/setup',
  sensitiveLimiter,
  // Authorize before validating the body, so callers without a valid token (or after setup
  // is done) are refused outright instead of receiving field-validation details.
  ah(async (req, _res, next) => {
    if (await User.exists({ role: 'owner' })) throw forbidden('Setup has already been completed');
    if (!env.setupToken) throw forbidden('SETUP_TOKEN is not configured on the server');
    const given = typeof req.body?.setupToken === 'string' ? req.body.setupToken : '';
    const a = Buffer.from(sha256(given));
    const b = Buffer.from(sha256(env.setupToken));
    if (!crypto.timingSafeEqual(a, b)) throw forbidden('Invalid setup token');
    next();
  }),
  validate(
    z.object({
      setupToken: z.string().min(1, 'Setup token is required'),
      name: z.string().trim().min(2).max(120),
      employeeId: z.string().trim().min(1).max(40),
      phone: phoneSchema,
      username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,60}$/, 'Username: 3-60 letters, numbers, . _ -'),
      password: passwordSchema,
      companyName: z.string().trim().max(150).optional(),
    })
  ),
  ah(async (req, res) => {
    const owner = await User.create({
      name: req.body.name,
      employeeId: req.body.employeeId,
      username: req.body.username,
      phone: req.body.phone,
      passwordHash: await bcrypt.hash(req.body.password, 12),
      role: 'owner',
    });
    if (req.body.companyName) {
      await Setting.get();
      await Setting.updateOne({ key: 'global' }, { companyName: req.body.companyName });
    }
    req.user = owner;
    await audit(req, { action: 'OWNER_SETUP', targetType: 'User', targetId: owner._id });
    issueToken(res, owner);
    res.status(201).json({ user: owner });
  })
);

/* ---------- Login / logout ---------- */

router.post(
  '/login',
  loginLimiter,
  validate(z.object({ username: z.string().trim().toLowerCase().min(1).max(60), password: z.string().min(1).max(200) })),
  ah(async (req, res) => {
    const user = await User.findOne({ username: req.body.username }).select('+passwordHash +failedLogins +lockUntil +tokenVersion');
    if (!user) {
      await bcrypt.compare(req.body.password, DUMMY_HASH);
      throw unauthorized('Invalid username or password');
    }
    if (user.lockUntil && user.lockUntil > new Date()) {
      throw unauthorized(`Account temporarily locked after failed attempts. Try again after ${LOCK_MINUTES} minutes.`);
    }
    const ok = await bcrypt.compare(req.body.password, user.passwordHash);
    if (!ok) {
      user.failedLogins = (user.failedLogins || 0) + 1;
      if (user.failedLogins >= MAX_FAILED) {
        user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
        user.failedLogins = 0;
      }
      await user.save();
      throw unauthorized('Invalid username or password');
    }
    if (!user.isActive) throw unauthorized('Your account has been deactivated. Contact your administrator.');
    user.failedLogins = 0;
    user.lockUntil = undefined;
    user.lastLoginAt = new Date();
    await user.save();
    issueToken(res, user);
    res.json({ user });
  })
);

router.post('/logout', (_req, res) => {
  clearToken(res);
  res.json({ message: 'Logged out' });
});

router.get(
  '/me',
  requireAuth,
  ah(async (req, res) => {
    const user = await User.findById(req.user._id)
      .populate('assignedEngineerId', 'name employeeId phone')
      .populate('assignedProjectIds', 'projectName projectCode siteAddress status');
    res.json({ user });
  })
);

router.post(
  '/change-password',
  requireAuth,
  sensitiveLimiter,
  validate(z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema })),
  ah(async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash +tokenVersion');
    if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) throw badRequest('Current password is incorrect');
    if (req.body.currentPassword === req.body.newPassword) throw badRequest('New password must be different');
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    user.mustChangePassword = false;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await audit(req, { action: 'PASSWORD_CHANGE', targetType: 'User', targetId: user._id });
    issueToken(res, user);
    res.json({ message: 'Password updated' });
  })
);

/* ---------- Self-service password reset: mobile OTP ---------- */

router.post(
  '/otp/request',
  otpRequestLimiter,
  validate(z.object({ phone: phoneSchema })),
  ah(async (req, res) => {
    const result = await requestOtp(req.body.phone, {
      findUser: (phone) => User.findOne({ phone, isActive: true }).select('+otpSentAt +otpSendLog'),
      // Atomic: only one request per resend window can store (and send) a new OTP
      storeOtp: async (user, fields, resendCutoff) => {
        const r = await User.updateOne(
          { _id: user._id, $or: [{ otpSentAt: { $exists: false } }, { otpSentAt: null }, { otpSentAt: { $lte: resendCutoff } }] },
          { $set: fields }
        );
        return r.modifiedCount === 1;
      },
      send: (phone, otp, user) => {
        sendOtp(phone, otp);
        audit({ ip: req.ip, user }, { action: 'PASSWORD_RESET_OTP_REQUEST', targetType: 'User', targetId: user._id });
      },
    });
    res.json(result);
  })
);

router.post(
  '/otp/verify',
  otpVerifyLimiter,
  validate(z.object({ phone: z.string().max(30), otp: z.string().trim().max(10), newPassword: passwordSchema })),
  ah(async (req, res) => {
    const result = await verifyOtp(req.body.phone, req.body.otp, {
      // Atomic: counts one attempt on a live OTP (not expired, under the attempt limit)
      reserveAttempt: (phone, now) =>
        User.findOneAndUpdate(
          {
            phone,
            isActive: true,
            otpHash: { $exists: true },
            otpExpires: { $gt: new Date(now) },
            otpAttempts: { $lt: OTP_RULES.maxAttempts },
          },
          { $inc: { otpAttempts: 1 } },
          { new: true }
        ).select('+otpHash'),
      // Single use: only succeeds while this exact OTP is still stored
      completeReset: async (user) => {
        const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
        const r = await User.updateOne(
          { _id: user._id, otpHash: user.otpHash },
          {
            $set: { passwordHash, mustChangePassword: false, failedLogins: 0 },
            $inc: { tokenVersion: 1 }, // logs out every existing session
            $unset: { otpHash: 1, otpExpires: 1, otpAttempts: 1, lockUntil: 1 },
          }
        );
        return r.modifiedCount === 1;
      },
    });
    if (!result.ok) throw badRequest(OTP_MESSAGES.invalid);
    req.user = result.user;
    await audit(req, { action: 'PASSWORD_RESET_OTP', targetType: 'User', targetId: result.user._id });
    res.json({ message: result.message });
  })
);

module.exports = router;
