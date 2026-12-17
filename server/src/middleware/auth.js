const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const { unauthorized, forbidden, ah } = require('../utils/http');

const COOKIE_NAME = 'sa_token';

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSecure ? 'strict' : 'lax',
    path: '/',
  };
}

function issueToken(res, user) {
  const token = jwt.sign({ sub: String(user._id), role: user.role, v: user.tokenVersion || 0 }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
  const decoded = jwt.decode(token);
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), expires: new Date(decoded.exp * 1000) });
}

function clearToken(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

/** Verifies the JWT cookie and loads the current, active user from the DB on every request. */
const requireAuth = ah(async (req, _res, next) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw unauthorized();
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw unauthorized('Session expired. Please log in again.');
  }
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.isActive) throw unauthorized('Account is inactive');
  if ((user.tokenVersion || 0) !== payload.v) throw unauthorized('Session expired. Please log in again.');
  req.user = user;
  next();
});

/** Role gate – the server is the source of truth for permissions. */
const allow = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  return next();
};

/**
 * CSRF defence for cookie auth: state-changing requests must carry a custom header,
 * which browsers will not send cross-site without a CORS preflight we reject.
 */
function requireXHR(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'XMLHttpRequest') return next(forbidden('Missing request header'));
  return next();
}

module.exports = { requireAuth, allow, issueToken, clearToken, requireXHR, COOKIE_NAME };
