const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const exemptPaths = new Set([
  '/api/v1/auth/register/start',
  '/api/v1/auth/register/verify',
  '/api/v1/auth/login',
  '/api/v1/auth/forgot-password',
]);
function csrfProtection(req, res, next) {
  const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  const usesCookieAuth = Boolean(req.cookies?.access_token || req.cookies?.refresh_token);
  const isReset = req.path.startsWith('/api/v1/auth/reset-password/');
  const isVerify = req.path.startsWith('/api/v1/auth/verify-email/');
  if (!mutating || !usesCookieAuth || exemptPaths.has(req.path) || isReset || isVerify)
    return next();
  const cookieToken = req.cookies?.csrf_token;
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken || cookieToken.length !== headerToken.length) {
    return next(new ApiError(403, 'Invalid CSRF token'));
  }
  const valid = crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken));
  return valid ? next() : next(new ApiError(403, 'Invalid CSRF token'));
}
module.exports = csrfProtection;
