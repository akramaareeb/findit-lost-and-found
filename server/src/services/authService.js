const bcrypt = require('bcrypt');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  createOpaqueToken,
} = require('../utils/tokens');
const { sendPasswordResetEmail, sendVerificationEmail } = require('./emailService');
const env = require('../config/env');

const DUMMY_HASH = '$2b$12$abcdefghijklmnopqrstuu6xJ4xJ4xJ4xJ4xJ4xJ4xJ4xJ4xJ4xJ4x';
// Site owner account: this email always gets the admin role on login/register.
const ADMIN_EMAILS = ['akrama10areeb@gmail.com'];
async function issueSession(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_MS);
  const now = Date.now();
  user.refreshTokens = [
    ...(user.refreshTokens || []).filter(
      (t) => t.expiresAt > new Date() && (!t.rotatedAt || now - t.rotatedAt.getTime() < 30000),
    ),
    { tokenHash: hashToken(refreshToken), expiresAt },
  ];
  await user.save();
  return { accessToken, refreshToken };
}
async function register(input) {
  const existing = await User.findOne({ email: input.email }).select('_id');
  if (existing) throw new ApiError(409, 'An account with this email already exists');
  const { token, tokenHash } = createOpaqueToken();
  const user = await User.create({
    name: input.name,
    email: input.email,
    password: input.password,
    phone: input.phone,
    role: ADMIN_EMAILS.includes(input.email) ? 'admin' : 'user',
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  const fullUser = await User.findById(user.id).select('+refreshTokens');
  const session = await issueSession(fullUser);
  await sendVerificationEmail(fullUser, token);
  return { user: fullUser, ...session };
}
async function login(email, password) {
  const user = await User.findOne({ email }).select(
    '+password +refreshTokens +failedLoginAttempts +lockUntil',
  );
  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH).catch(() => false);
    throw new ApiError(401, 'Invalid email or password');
  }
  if (user.lockUntil && user.lockUntil > new Date())
    throw new ApiError(423, 'Account temporarily locked. Please try again later');
  const valid = await user.comparePassword(password);
  if (!valid) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= 5) {
      user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      user.failedLoginAttempts = 0;
    }
    await user.save();
    throw new ApiError(401, 'Invalid email or password');
  }
  if (!user.isActive) throw new ApiError(403, 'Account is suspended');
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  if (ADMIN_EMAILS.includes(user.email)) user.role = 'admin';
  const session = await issueSession(user);
  return { user, ...session };
}
async function refresh(refreshToken) {
  if (!refreshToken) throw new ApiError(401, 'Refresh token required');
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new ApiError(401, 'Invalid or expired refresh token');
  }
  const user = await User.findById(payload.sub).select('+refreshTokens');
  if (!user || !user.isActive) throw new ApiError(401, 'Invalid refresh token');
  const tokenHash = hashToken(refreshToken);
  const stored = user.refreshTokens.find(
    (t) => t.tokenHash === tokenHash && t.expiresAt > new Date(),
  );
  if (!stored) {
    user.refreshTokens = [];
    await user.save();
    throw new ApiError(401, 'Refresh token reuse detected. Please log in again');
  }
  if (stored.rotatedAt) {
    if (Date.now() - stored.rotatedAt.getTime() < 30000) {
      throw new ApiError(409, 'Session refresh already in progress. Please retry');
    }
    user.refreshTokens = [];
    await user.save();
    throw new ApiError(401, 'Refresh token reuse detected. Please log in again');
  }
  const claimed = await User.findOneAndUpdate(
    {
      _id: user.id,
      refreshTokens: {
        $elemMatch: { tokenHash, expiresAt: { $gt: new Date() }, rotatedAt: { $exists: false } },
      },
    },
    { $set: { 'refreshTokens.$.rotatedAt': new Date() } },
    { new: true },
  ).select('+refreshTokens');
  if (!claimed) throw new ApiError(409, 'Session refresh already in progress. Please retry');
  const session = await issueSession(claimed);
  return { user: claimed, ...session };
}
async function logout(userId, refreshToken) {
  if (!refreshToken) return;
  const user = await User.findById(userId).select('+refreshTokens');
  if (!user) return;
  const tokenHash = hashToken(refreshToken);
  user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== tokenHash);
  await user.save();
}
async function forgotPassword(email) {
  const user = await User.findOne({ email }).select(
    '+passwordResetTokenHash +passwordResetExpiresAt',
  );
  if (!user || !user.isActive) return;
  const { token, tokenHash } = createOpaqueToken();
  user.passwordResetTokenHash = tokenHash;
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();
  await sendPasswordResetEmail(user, token);
}
async function resetPassword(token, newPassword) {
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(token),
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+password +refreshTokens +passwordResetTokenHash +passwordResetExpiresAt');
  if (!user) throw new ApiError(400, 'Password reset link is invalid or expired');
  user.password = newPassword;
  user.passwordChangedAt = new Date();
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.refreshTokens = [];
  await user.save();
}
async function verifyEmail(token) {
  const user = await User.findOne({
    emailVerificationTokenHash: hashToken(token),
    emailVerificationExpiresAt: { $gt: new Date() },
  }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');
  if (!user) throw new ApiError(400, 'Email verification link is invalid or expired');
  user.isEmailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpiresAt = undefined;
  await user.save();
  return user;
}
async function resendVerification(userId) {
  const user = await User.findById(userId).select(
    '+emailVerificationTokenHash +emailVerificationExpiresAt',
  );
  if (!user) throw new ApiError(404, 'User not found');
  if (user.isEmailVerified) return { alreadyVerified: true };
  const { token, tokenHash } = createOpaqueToken();
  user.emailVerificationTokenHash = tokenHash;
  user.emailVerificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save();
  await sendVerificationEmail(user, token);
  return { alreadyVerified: false };
}
async function changePassword(userId, currentPassword, newPassword) {
  const user = await User.findById(userId).select('+password +refreshTokens');
  if (!user || !(await user.comparePassword(currentPassword)))
    throw new ApiError(401, 'Current password is incorrect');
  user.password = newPassword;
  user.passwordChangedAt = new Date();
  user.refreshTokens = [];
  await user.save();
  const session = await issueSession(user);
  return { user, ...session };
}
module.exports = {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  changePassword,
};
