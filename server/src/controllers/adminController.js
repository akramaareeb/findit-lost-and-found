const { User, Item, Claim, Report } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { deleteImages } = require('../services/storageService');
const authService = require('../services/authService');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function pagination(req) {
  return { page: req.validatedQuery.page, limit: req.validatedQuery.limit };
}
const dashboard = asyncHandler(async (req, res) => {
  const [users, items, activeItems, claims, pendingClaims, openReports, recoveredItems] =
    await Promise.all([
      User.countDocuments(),
      Item.countDocuments(),
      Item.countDocuments({ status: 'active' }),
      Claim.countDocuments(),
      Claim.countDocuments({ status: 'pending' }),
      Report.countDocuments({ status: 'open' }),
      Item.countDocuments({ status: { $in: ['recovered', 'returned'] } }),
    ]);
  const byCategory = await Item.aggregate([
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  res.status(200).json({
    success: true,
    data: {
      stats: { users, items, activeItems, claims, pendingClaims, openReports, recoveredItems },
      byCategory,
    },
  });
});
const listUsers = asyncHandler(async (req, res) => {
  const { page, limit } = pagination(req);
  const filter = {};
  if (req.validatedQuery.search)
    filter.$or = [
      { name: { $regex: escapeRegex(req.validatedQuery.search), $options: 'i' } },
      { email: { $regex: escapeRegex(req.validatedQuery.search), $options: 'i' } },
    ];
  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: { users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
  });
});
const updateUserStatus = asyncHandler(async (req, res) => {
  if (String(req.validatedParams.id) === String(req.user.id))
    throw new ApiError(400, 'You cannot suspend your own account');
  const user = await User.findByIdAndUpdate(
    req.validatedParams.id,
    { isActive: req.body.isActive },
    { new: true },
  );
  if (!user) throw new ApiError(404, 'User not found');
  res.status(200).json({
    success: true,
    message: req.body.isActive ? 'User activated' : 'User suspended',
    data: { user },
  });
});
const updateUserRole = asyncHandler(async (req, res) => {
  if (String(req.validatedParams.id) === String(req.user.id))
    throw new ApiError(400, 'You cannot change your own role');
  const user = await User.findByIdAndUpdate(
    req.validatedParams.id,
    { role: req.body.role },
    { new: true },
  );
  if (!user) throw new ApiError(404, 'User not found');
  res.status(200).json({ success: true, message: 'User role updated', data: { user } });
});
const listItems = asyncHandler(async (req, res) => {
  const { page, limit } = pagination(req);
  const filter = {};
  if (req.validatedQuery.status) filter.status = req.validatedQuery.status;
  if (req.validatedQuery.search)
    filter.title = { $regex: escapeRegex(req.validatedQuery.search), $options: 'i' };
  const [items, total] = await Promise.all([
    Item.find(filter)
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Item.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: { items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
  });
});
const deleteItem = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.validatedParams.id);
  if (!item) throw new ApiError(404, 'Item not found');
  if (item.status === 'removed') throw new ApiError(404, 'Item not found');
  const images = item.images;
  item.status = 'removed';
  item.images = [];
  await item.save();
  await deleteImages(images);
  res.status(200).json({ success: true, message: 'Item removed by admin' });
});
const listClaims = asyncHandler(async (req, res) => {
  const { page, limit } = pagination(req);
  const filter = {};
  if (req.validatedQuery.status) filter.status = req.validatedQuery.status;
  if (req.validatedQuery.search) {
    filter.$or = [
      { description: { $regex: escapeRegex(req.validatedQuery.search), $options: 'i' } },
      { proofDetails: { $regex: escapeRegex(req.validatedQuery.search), $options: 'i' } },
    ];
  }
  const [claims, total] = await Promise.all([
    Claim.find(filter)
      .populate('item', 'title type status')
      .populate('claimant', 'name email')
      .populate('owner', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Claim.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: { claims, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
  });
});
const listReports = asyncHandler(async (req, res) => {
  const { page, limit } = pagination(req);
  const filter = {};
  if (req.validatedQuery.status) filter.status = req.validatedQuery.status;
  if (req.validatedQuery.search) {
    filter.$or = [
      { reason: { $regex: escapeRegex(req.validatedQuery.search), $options: 'i' } },
      { description: { $regex: escapeRegex(req.validatedQuery.search), $options: 'i' } },
      { targetType: { $regex: escapeRegex(req.validatedQuery.search), $options: 'i' } },
    ];
  }
  const [reports, total] = await Promise.all([
    Report.find(filter)
      .populate('reportedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Report.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: { reports, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
  });
});
const updateReportStatus = asyncHandler(async (req, res) => {
  const report = await Report.findByIdAndUpdate(
    req.validatedParams.id,
    { status: req.body.status, reviewedBy: req.user.id },
    { new: true },
  );
  if (!report) throw new ApiError(404, 'Report not found');
  res.status(200).json({ success: true, message: 'Report updated', data: { report } });
});
const categories = require('./categoryController').listCategories;
const deleteUser = asyncHandler(async (req, res) => {
  if (String(req.validatedParams.id) === String(req.user.id))
    throw new ApiError(400, 'Use your profile page to delete your own account');
  const target = await User.findById(req.validatedParams.id).select('email');
  if (!target) throw new ApiError(404, 'User not found');
  if (authService.ADMIN_EMAILS.includes(target.email))
    throw new ApiError(403, 'The site owner account cannot be deleted');
  await authService.deleteAccount(req.validatedParams.id);
  res.status(200).json({ success: true, message: 'User account permanently deleted' });
});
module.exports = {
  dashboard,
  listUsers,
  updateUserStatus,
  updateUserRole,
  listItems,
  deleteItem,
  listClaims,
  listReports,
  updateReportStatus,
  categories,
  deleteUser,
};
