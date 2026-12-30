const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

function assertSecrets() {
  if (!env.JWT_ACCESS_SECRET || !env.JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be configured');
  }
}
function signAccessToken(user, sid) {
  assertSecrets();
  return jwt.sign({ sub: user.id, type: 'access', sid }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    algorithm: 'HS256',
  });
}
function signRefreshToken(user) {
  assertSecrets();
  return jwt.sign(
    { sub: user.id, type: 'refresh', jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN,
      algorithm: 'HS256',
    },
  );
}
function verifyAccessToken(token) {
  assertSecrets();
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
  if (payload.type !== 'access') throw new Error('Invalid token type');
  return payload;
}
function verifyRefreshToken(token) {
  assertSecrets();
  const payload = jwt.verify(token, env.JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
  if (payload.type !== 'refresh') throw new Error('Invalid token type');
  return payload;
}
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
function createOpaqueToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, tokenHash: hashToken(token) };
}
function cookieOptions(maxAge, path = '/') {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    maxAge,
    path,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}
function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie('access_token', accessToken, cookieOptions(env.JWT_ACCESS_EXPIRES_MS));
  res.cookie('refresh_token', refreshToken, cookieOptions(env.JWT_REFRESH_EXPIRES_MS));
  const csrfToken = crypto.randomBytes(32).toString('hex');
  res.cookie('csrf_token', csrfToken, {
    ...cookieOptions(env.JWT_REFRESH_EXPIRES_MS),
    httpOnly: false,
  });
  return csrfToken;
}
function clearAuthCookies(res) {
  res.clearCookie('access_token', cookieOptions(0));
  res.clearCookie('refresh_token', cookieOptions(0));
  res.clearCookie('refresh_token', cookieOptions(0, '/api/v1/auth'));
  res.clearCookie('csrf_token', { ...cookieOptions(0), httpOnly: false });
}
module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  createOpaqueToken,
  setAuthCookies,
  clearAuthCookies,
};
