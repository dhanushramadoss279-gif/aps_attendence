/**
 * Mobile OTP password reset: rules and checks.
 * Database access is passed in (see routes/auth.js), so the rules can be unit-tested without MongoDB.
 */
const crypto = require('crypto');
const env = require('../config/env');
const { normalizeIndianMobile } = require('../utils/phone');

const OTP_RULES = {
  ttlMs: 5 * 60 * 1000, // OTP valid for 5 minutes
  resendMs: 60 * 1000, // at most one OTP per minute per account
  maxPerHour: 5, // at most 5 OTPs per phone per hour
  maxAttempts: 5, // wrong guesses before the OTP is dead
};

const OTP_MESSAGES = {
  requested: 'If this number is registered, an OTP has been sent',
  invalid: 'OTP is invalid or expired',
  reset: 'Your password has been reset. You can now sign in with the new password.',
};

const HOUR = 60 * 60 * 1000;

/** Server-side pepper derived from JWT_SECRET, so a database leak alone cannot brute-force OTP hashes */
const pepper = (secret = env.jwtSecret) => crypto.createHash('sha256').update(`siteattend-otp-pepper:${secret}`).digest();

const generateOtp = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

/** HMAC-SHA256 of "<userId>:<otp>" keyed with the pepper (hex) */
const hashOtp = (userId, otp, secret) => crypto.createHmac('sha256', pepper(secret)).update(`${userId}:${otp}`).digest('hex');

/** Timing-safe comparison of a submitted OTP with the stored hash */
function otpMatches(userId, otp, storedHash, secret) {
  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp) || typeof storedHash !== 'string') return false;
  const a = Buffer.from(hashOtp(userId, otp, secret), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const recentSends = (log, now) => (log || []).map((d) => new Date(d)).filter((d) => now - d.getTime() < HOUR);

/** May a new OTP be sent to this account now? */
function sendGate(user, now) {
  if (user.otpSentAt && now - new Date(user.otpSentAt).getTime() < OTP_RULES.resendMs) return { ok: false, reason: 'cooldown' };
  const recent = recentSends(user.otpSendLog, now);
  if (recent.length >= OTP_RULES.maxPerHour) return { ok: false, reason: 'hourly_limit' };
  return { ok: true, recent };
}

/** Is there a live OTP on this account that may still be guessed? */
function isVerifiable(user, now) {
  return Boolean(
    user && user.otpHash && user.otpExpires && new Date(user.otpExpires).getTime() > now && (user.otpAttempts || 0) < OTP_RULES.maxAttempts
  );
}

/**
 * Issue an OTP if the phone belongs to an active account and the send limits allow it.
 * Always resolves to the same generic message, so callers cannot tell which numbers are registered.
 * deps: findUser(phone) -> user|null; storeOtp(user, fields, resendCutoff) -> boolean; send(phone, otp, user)
 */
async function requestOtp(phoneInput, { findUser, storeOtp, send, now = Date.now() }) {
  const generic = { message: OTP_MESSAGES.requested };
  const phone = normalizeIndianMobile(phoneInput);
  if (!phone) return generic;
  const user = await findUser(phone);
  if (!user) return generic;
  const gate = sendGate(user, now);
  if (!gate.ok) return generic;

  const otp = generateOtp();
  const stored = await storeOtp(
    user,
    {
      otpHash: hashOtp(user._id, otp),
      otpExpires: new Date(now + OTP_RULES.ttlMs),
      otpAttempts: 0,
      otpSentAt: new Date(now),
      otpSendLog: [...gate.recent, new Date(now)],
    },
    new Date(now - OTP_RULES.resendMs)
  );
  if (stored) send(phone, otp, user); // not awaited: response time must not depend on the SMS provider
  return generic;
}

/**
 * Check an OTP and reset the password.
 * deps: reserveAttempt(phone, now) -> user|null (atomically counts one attempt on a live OTP and returns
 *       the user with otpHash); completeReset(user) -> boolean (single use: clears the OTP)
 * Resolves to { ok: true, user } or { ok: false, message } with one message for every failure.
 */
async function verifyOtp(phoneInput, otp, { reserveAttempt, completeReset, now = Date.now() }) {
  const fail = { ok: false, message: OTP_MESSAGES.invalid };
  const phone = normalizeIndianMobile(phoneInput);
  if (!phone || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) return fail;
  const user = await reserveAttempt(phone, now);
  if (!user || !otpMatches(user._id, otp, user.otpHash)) return fail;
  if (!(await completeReset(user))) return fail;
  return { ok: true, message: OTP_MESSAGES.reset, user };
}

module.exports = { OTP_RULES, OTP_MESSAGES, generateOtp, hashOtp, otpMatches, sendGate, isVerifiable, requestOtp, verifyOtp };
