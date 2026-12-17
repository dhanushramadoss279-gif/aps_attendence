const env = require('../config/env');

function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Server error';
  let details = err.details;

  if (err.name === 'ValidationError') {
    status = 400;
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    message = details[0]?.message || 'Validation failed';
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyPattern || err.keyValue || {}).join(', ');
    message = field.includes('dateKey')
      ? 'Attendance already exists for this worker on this date'
      : field === 'phone'
        ? 'This mobile number is already used by another account'
        : `A record with this ${field} already exists`;
  }

  if (status >= 500) {
    console.error(err);
    if (env.isProd) message = 'Something went wrong. Please try again.';
  }
  res.status(status).json({ message, details });
}

module.exports = { notFoundHandler, errorHandler };
