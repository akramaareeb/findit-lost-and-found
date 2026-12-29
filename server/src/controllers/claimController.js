const Claim = require('../models/Claim');
const Item = require('../models/Item');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { createNotificationSafe } = require('../services/notificationService');

function sanitizeClaims(claims) {
  return claims.map((claim) => {
    const data = claim.toJSON();
    if (data.item?.location) delete data.item.location.geo;
    return data;
  });
}
const createClaim = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.body.itemId);
  if (!item || item.status !== 'active') throw new ApiError(404, 'Active item not found');
  if (String(item.createdBy) === String(req.user.id))
    throw new ApiError(400, 'You cannot claim your own report');
  let claim;
  try {
    claim = await Claim.create({
      item: item.id,
      claimant: req.user.id,
      owner: item.createdBy,
      description: req.body.description,
      proofDetails: req.body.proofDetails,
    });
  } catch (error) {
    if (error?.code === 11000) throw new ApiError(409, 'You already have a pending claim for this item');
    throw error;
  }
  await createNotificationSafe({
    recipient: item.createdBy,
    type: 'claim_created',
    title: 'New claim request',
    message: `${req.user.name} submitted a claim for "${item.title}".`,
    relatedResource: { resourceType: 'claim', resourceId: claim.id },
  });
  res.status(201).json({ success: true, message: 'Claim submitted successfully', data: { claim } });
});
const myClaims = asyncHandler(async (req, res) => {
  const claims = await Claim.find({ claimant: req.user.id })
    .populate('item', 'title type category status images location')
    .sort({ createdAt: -1 });
  res.status(200).json({ success: true, data: { claims: sanitizeClaims(claims) } });
});
const receivedClaims = asyncHandler(async (req, res) => {
  const claims = await Claim.find({ owner: req.user.id })
    .populate('item', 'title type category status images location')
    .populate('claimant', 'name profileImage')
    .sort({ createdAt: -1 });
  res.status(200).json({ success: true, data: { claims: sanitizeClaims(claims) } });
});
const updateClaimStatus = asyncHandler(async (req, res) => {
  const claim = await Claim.findById(req.validatedParams.id).populate('item');
  if (!claim) throw new ApiError(404, 'Claim not found');
  const { status } = req.body;
  if (status === 'cancelled') {
    if (String(claim.claimant) !== String(req.user.id))
      throw new ApiError(403, 'Only the claimant can cancel this claim');
  } else if (
    String(claim.owner) !== String(req.user.id) &&
    !['admin', 'moderator'].includes(req.user.role)
  ) {
    throw new ApiError(403, 'Only the item reporter can review this claim');
  }
  if (claim.status !== 'pending') throw new ApiError(409, 'This claim has already been reviewed');
  if (status === 'approved' && (!claim.item || claim.item.status !== 'active')) {
    throw new ApiError(409, 'This item is no longer active');
  }
  const updatedClaim = await Claim.findOneAndUpdate(
    { _id: claim.id, status: 'pending' },
    { status },
    { new: true },
  ).populate('item');
  if (!updatedClaim) throw new ApiError(409, 'This claim has already been reviewed');
  claim.status = updatedClaim.status;
  if (status === 'approved') {
    const nextItemStatus = claim.item.type === 'found' ? 'returned' : 'recovered';
    const updatedItem = await Item.findOneAndUpdate(
      { _id: claim.item.id, status: 'active' },
      { status: nextItemStatus },
      { new: true },
    );
    if (!updatedItem) {
      await Claim.updateOne({ _id: claim.id, status: 'approved' }, { status: 'pending' });
      throw new ApiError(409, 'This item is no longer active');
    }
    claim.item = updatedItem;
    await Claim.updateMany(
      { item: claim.item.id, _id: { $ne: claim.id }, status: 'pending' },
      { status: 'rejected' },
    );
  }
  const recipient = status === 'cancelled' ? claim.owner : claim.claimant;
  await createNotificationSafe({
    recipient,
    type: 'claim_status',
    title: 'Claim updated',
    message: `A claim for "${claim.item?.title || 'an item'}" was ${status}.`,
    relatedResource: { resourceType: 'claim', resourceId: claim.id },
  });
  res.status(200).json({ success: true, message: `Claim ${status}`, data: { claim } });
});
module.exports = { createClaim, myClaims, receivedClaims, updateClaimStatus };
