const User = require('../models/User');
const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const { setAuthCookies, clearAuthCookies, hashToken } = require('../utils/tokens');
const ApiError = require('../utils/ApiError');
const { uploadImage, deleteImages } = require('../services/storageService');

const getProfile = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: req.user } });
});
const updateProfile = asyncHandler(async (req, res) => {
  const update = { $set: {}, $unset: {} };
  if (req.body.name !== undefined) update.$set.name = req.body.name;
  if (req.body.phone === null || req.body.phone === '') update.$unset.phone = '';
  else if (req.body.phone !== undefined) update.$set.phone = req.body.phone;
  if (!Object.keys(update.$set).length) delete update.$set;
  if (!Object.keys(update.$unset).length) delete update.$unset;
  const user = await User.findByIdAndUpdate(req.user.id, update, {
    new: true,
    runValidators: true,
  });
  res.status(200).json({ success: true, message: 'Profile updated successfully', data: { user } });
});
const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword(
    req.user.id,
    req.body.currentPassword,
    req.body.newPassword,
  );
  const csrfToken = setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(200).json({
    success: true,
    message: 'Password changed successfully',
    data: { user: result.user, csrfToken },
  });
});

const updateProfileImage = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Profile image is required');
  const uploaded = await uploadImage(req.file);
  const user = await User.findById(req.user.id);
  const oldImage = user.profileImage?.publicId ? [user.profileImage] : [];
  try {
    user.profileImage = uploaded;
    await user.save();
  } catch (error) {
    await deleteImages([uploaded]);
    throw error;
  }
  await deleteImages(oldImage);
  res.status(200).json({ success: true, message: 'Profile image updated', data: { user } });
});
const removeProfileImage = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  const oldImage = user.profileImage?.publicId ? [user.profileImage] : [];
  user.profileImage = undefined;
  await user.save();
  await deleteImages(oldImage);
  res.status(200).json({ success: true, message: 'Profile photo removed', data: { user } });
});
const deleteMyAccount = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+password');
  if (!user || !(await user.comparePassword(req.body.password || '')))
    throw new ApiError(401, 'Password is incorrect');
  await authService.deleteAccount(req.user.id);
  clearAuthCookies(res);
  res.status(200).json({ success: true, message: 'Your account has been permanently deleted' });
});
function deviceName(ua = '') {
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Android/.test(ua) ? 'Android phone' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows computer' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device';
  return `${browser} on ${os}`;
}
const listSessions = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+refreshTokens');
  const currentHash = req.cookies?.refresh_token ? hashToken(req.cookies.refresh_token) : '';
  const sessions = (user.refreshTokens || [])
    .filter((t) => t.expiresAt > new Date() && !t.rotatedAt)
    .map((t) => ({
      id: String(t._id),
      device: deviceName(t.device),
      ip: t.ip || '',
      loginAt: t.createdAt,
      lastUsedAt: t.lastUsedAt || t.createdAt,
      current: t.tokenHash === currentHash,
    }))
    .sort((a, b) => new Date(b.lastUsedAt) - new Date(a.lastUsedAt));
  res.status(200).json({ success: true, data: { sessions } });
});
const revokeSession = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+refreshTokens');
  const before = user.refreshTokens.length;
  user.refreshTokens = user.refreshTokens.filter((t) => String(t._id) !== req.params.id);
  if (user.refreshTokens.length === before) throw new ApiError(404, 'Session not found');
  await user.save();
  res.status(200).json({ success: true, message: 'Device logged out' });
});
const revokeOtherSessions = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+refreshTokens');
  const currentHash = req.cookies?.refresh_token ? hashToken(req.cookies.refresh_token) : '';
  user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash === currentHash);
  await user.save();
  res.status(200).json({ success: true, message: 'All other devices logged out' });
});
module.exports = {
  getProfile,
  updateProfile,
  changePassword,
  updateProfileImage,
  removeProfileImage,
  deleteMyAccount,
  listSessions,
  revokeSession,
  revokeOtherSessions,
};
