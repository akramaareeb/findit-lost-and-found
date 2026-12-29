const { User, Item, Claim, Message, Report } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const createReport = asyncHandler(async (req, res) => {
  const { targetType, targetId } = req.body;
  let target;
  if (targetType === 'user') target = await User.findById(targetId);
  if (targetType === 'item') target = await Item.findById(targetId);
  if (targetType === 'claim') target = await Claim.findById(targetId);
  if (targetType === 'message') target = await Message.findById(targetId);
  if (!target) throw new ApiError(404, 'Report target not found');
  if (targetType === 'user' && String(target.id) === String(req.user.id)) {
    throw new ApiError(400, 'You cannot report your own account');
  }
  if (
    targetType === 'claim' &&
    ![String(target.claimant), String(target.owner)].includes(String(req.user.id)) &&
    !['admin', 'moderator'].includes(req.user.role)
  ) {
    throw new ApiError(403, 'You can only report a claim you are involved in');
  }
  if (
    targetType === 'message' &&
    ![String(target.sender), String(target.receiver)].includes(String(req.user.id)) &&
    !['admin', 'moderator'].includes(req.user.role)
  ) {
    throw new ApiError(403, 'You can only report a message you are involved in');
  }
  const report = await Report.create({ ...req.body, reportedBy: req.user.id });
  res.status(201).json({ success: true, message: 'Report submitted for review', data: { report } });
});
module.exports = { createReport };
