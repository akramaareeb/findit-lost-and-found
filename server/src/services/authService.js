const bcrypt = require('bcrypt');
const { User, Item, Claim, Conversation, Message, Notification, Report } = require('../models');
const { deleteImages } = require('./storageService');
const ApiError = require('../utils/ApiError');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  createOpaqueToken,
} = require('../utils/tokens');
const { sendPasswordResetEmail, sendVerificationEmail, sendOtpEmail } = require('./emailService');
const crypto = require('crypto');
const env = require('../config/env');

const DUMMY_HASH = '$2b$12$abcdefghijklmnopqrstuu6xJ4xJ4xJ4xJ4xJ4xJ4xJ4xJ4xJ4xJ4x';
// Site owner account: this email always gets the admin role on login/register.
const ADMIN_EMAILS = ['akrama10areeb@gmail.com'];
async function issueSession(user, meta = {}) {
  const sid = crypto.randomUUID();
  const accessToken = signAccessToken(user, sid);
  const refreshToken = signRefreshToken(user);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_MS);
  const now = Date.now();
  user.refreshTokens = [
    ...(user.refreshTokens || []).filter(
      (t) => t.expiresAt > new Date() && (!t.rotatedAt || now - t.rotatedAt.getTime() < 30000),
    ),
    { sid, tokenHash: hashToken(refreshToken), expiresAt, device: meta.device, ip: meta.ip, lastUsedAt: new Date() },
  ];
  await user.save();
  return { accessToken, refreshToken };
}
const pendingRegistrations = new Map();
async function registerStart(input) {
  const existing = await User.findOne({ email: input.email }).select('_id');
  if (existing) throw new ApiError(409, 'An account with this email already exists');
  const otp = String(crypto.randomInt(100000, 1000000));
  pendingRegistrations.set(input.email, {
    input,
    otpHash: hashToken(otp),
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
  });
  await sendOtpEmail(input.email, otp);
  return { email: input.email };
}
async function registerVerify(email, otp, meta) {
  const pending = pendingRegistrations.get(email);
  if (!pending || pending.expiresAt < Date.now()) {
    pendingRegistrations.delete(email);
    throw new ApiError(400, 'Verification code expired. Please register again');
  }
  pending.attempts += 1;
  if (pending.attempts > 5) {
    pendingRegistrations.delete(email);
    throw new ApiError(429, 'Too many wrong codes. Please register again');
  }
  if (hashToken(otp) !== pending.otpHash) throw new ApiError(400, 'Wrong verification code');
  pendingRegistrations.delete(email);
  const input = pending.input;
  const existing = await User.findOne({ email }).select('_id');
  if (existing) throw new ApiError(409, 'An account with this email already exists');
  const user = await User.create({
    name: input.name,
    email: input.email,
    password: input.password,
    phone: input.phone,
    role: ADMIN_EMAILS.includes(input.email) ? 'admin' : 'user',
    isEmailVerified: true,
  });
  const fullUser = await User.findById(user.id).select('+refreshTokens');
  const session = await issueSession(fullUser, meta);
  return { user: fullUser, ...session };
}
async function login(email, password, meta) {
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
  const session = await issueSession(user, meta);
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
  const session = await issueSession(claimed, { device: stored.device, ip: stored.ip });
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
async function deleteAccount(userId) {
  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, 'User not found');
  const items = await Item.find({ createdBy: userId }).select('images');
  const itemIds = items.map((i) => i._id);
  const conversations = await Conversation.find({ participants: userId }).select('_id');
  const conversationIds = conversations.map((c) => c._id);
  await Message.deleteMany({ $or: [{ sender: userId }, { conversation: { $in: conversationIds } }] });
  await Conversation.deleteMany({ participants: userId });
  await Claim.deleteMany({ $or: [{ claimant: userId }, { owner: userId }, { item: { $in: itemIds } }] });
  await Notification.deleteMany({ recipient: userId });
  await Report.deleteMany({ $or: [{ reportedBy: userId }, { targetType: 'user', targetId: userId }] }).catch(() => {});
  await Item.deleteMany({ createdBy: userId });
  const images = items.flatMap((i) => i.images || []);
  if (user.profileImage?.publicId) images.push(user.profileImage);
  await deleteImages(images).catch(() => {});
  await User.findByIdAndDelete(userId);
}
module.exports = {
  deleteAccount,
  ADMIN_EMAILS,
  registerStart,
  registerVerify,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  changePassword,
};
