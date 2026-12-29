const User = require('../models/User');
const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const { setAuthCookies, clearAuthCookies } = require('../utils/tokens');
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
const deleteMyAccount = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+password');
  if (!user || !(await user.comparePassword(req.body.password || '')))
    throw new ApiError(401, 'Password is incorrect');
  await authService.deleteAccount(req.user.id);
  clearAuthCookies(res);
  res.status(200).json({ success: true, message: 'Your account has been permanently deleted' });
});
module.exports = { getProfile, updateProfile, changePassword, updateProfileImage, deleteMyAccount };
