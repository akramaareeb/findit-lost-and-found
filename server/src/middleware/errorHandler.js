const env = require('../config/env');
function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Route not found' });
}
function errorHandler(error, req, res, _next) {
  if (error?.name === 'ValidationError') {
    const details = Object.values(error.errors || {}).map((entry) => ({
      field: entry.path || 'request',
      message: entry.message || 'Invalid value',
    }));
    return res.status(400).json({ success: false, message: 'Validation failed', details });
  }
  if (error?.code === 11000) {
    return res
      .status(409)
      .json({ success: false, message: 'A record with this value already exists' });
  }
  const statusCode = error.statusCode || 500;
  if (statusCode >= 500) console.error(error);
  return res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 && env.isProduction ? 'Internal server error' : error.message,
    ...(error.details ? { details: error.details } : {}),
  });
}
module.exports = { notFound, errorHandler };
