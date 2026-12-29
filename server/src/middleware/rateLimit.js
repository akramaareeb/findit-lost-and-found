const { rateLimit } = require('express-rate-limit');
const common = { standardHeaders: 'draft-8', legacyHeaders: false };
const authLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: { success: false, message: 'Too many authentication attempts. Please try again later' },
});
const passwordResetLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { success: false, message: 'Too many password reset requests. Please try again later' },
});
const writeLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 180,
  message: { success: false, message: 'Too many requests. Please try again later' },
});
module.exports = { authLimiter, passwordResetLimiter, writeLimiter };
