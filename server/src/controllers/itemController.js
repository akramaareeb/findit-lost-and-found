const Item = require('../models/Item');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { uploadImages, deleteImages } = require('../services/storageService');
const { scoreMatch } = require('../services/matchingService');
const { assertActiveCategory } = require('./categoryController');

function parseList(value) {
  if (!value) return [];
  const list = Array.isArray(value) ? value : String(value).split(',');
  return [...new Set(list.map((item) => String(item).trim().toLowerCase()).filter(Boolean))].slice(
    0,
    15,
  );
}
function itemData(body, existingItem = null) {
  const data = {};
  for (const field of ['title', 'description', 'category', 'type', 'dateLostOrFound']) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  if (body.tags !== undefined) data.tags = parseList(body.tags);
  const hasLocation = ['locationLabel', 'city', 'state', 'country', 'longitude', 'latitude'].some(
    (f) => body[f] !== undefined,
  );
  if (hasLocation) {
    const existingLocation = existingItem?.location?.toObject
      ? existingItem.location.toObject()
      : existingItem?.location || {};
    data.location = {
      ...existingLocation,
      label: body.locationLabel !== undefined ? body.locationLabel : existingLocation.label,
      city: body.city !== undefined ? body.city || undefined : existingLocation.city,
      state: body.state !== undefined ? body.state || undefined : existingLocation.state,
      country: body.country !== undefined ? body.country || undefined : existingLocation.country,
    };
    if (body.longitude !== undefined) {
      data.location.geo = { type: 'Point', coordinates: [body.longitude, body.latitude] };
    }
  }
  return data;
}
function canManage(user, item) {
  return (
    String(item.createdBy?._id || item.createdBy) === String(user.id) ||
    ['admin', 'moderator'].includes(user.role)
  );
}
function publicItem(item) {
  const data = item.toJSON ? item.toJSON() : { ...item };
  if (data.location) delete data.location.geo;
  return data;
}
const createItem = asyncHandler(async (req, res) => {
  const category = await assertActiveCategory(req.body.category);
  const images = await uploadImages(req.files || []);
  try {
    const item = await Item.create({
      ...itemData({ ...req.body, category }),
      images,
      createdBy: req.user.id,
    });
    res
      .status(201)
      .json({ success: true, message: 'Item report created successfully', data: { item } });
  } catch (error) {
    await deleteImages(images);
    throw error;
  }
});
const listItems = asyncHandler(async (req, res) => {
  const { search, category, type, city, status, sort, page, limit } = req.validatedQuery;
  const filter = { status: status && status !== 'removed' ? status : 'active' };
  if (category) filter.category = category;
  if (type) filter.type = type;
  if (city)
    filter['location.city'] = {
      $regex: `^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
      $options: 'i',
    };
  if (search) filter.$text = { $search: search };
  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    'date-desc': { dateLostOrFound: -1 },
    'date-asc': { dateLostOrFound: 1 },
  };
  const [items, total] = await Promise.all([
    Item.find(filter)
      .populate('createdBy', 'name profileImage')
      .sort(sortMap[sort])
      .skip((page - 1) * limit)
      .limit(limit),
    Item.countDocuments(filter),
  ]);
  res.status(200).json({
    success: true,
    data: {
      items: items.map(publicItem),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    },
  });
});
const getItem = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.validatedParams.id).populate(
    'createdBy',
    'name profileImage',
  );
  if (!item || (item.status === 'removed' && (!req.user || !canManage(req.user, item))))
    throw new ApiError(404, 'Item not found');
  res.status(200).json({ success: true, data: { item: publicItem(item) } });
});
const myReports = asyncHandler(async (req, res) => {
  const items = await Item.find({ createdBy: req.user.id, status: { $ne: 'removed' } }).sort({ createdAt: -1 });
  res.status(200).json({ success: true, data: { items } });
});
const updateItem = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.validatedParams.id);
  if (!item) throw new ApiError(404, 'Item not found');
  if (!canManage(req.user, item)) throw new ApiError(403, 'You can only update your own reports');
  const removeIds = parseList(req.body.removeImageIds);
  const removed = item.images.filter((image) => removeIds.includes(image.publicId.toLowerCase()));
  const kept = item.images.filter((image) => !removeIds.includes(image.publicId.toLowerCase()));
  if (kept.length + (req.files?.length || 0) > 5)
    throw new ApiError(400, 'Maximum 5 images allowed');
  const category =
    req.body.category !== undefined ? await assertActiveCategory(req.body.category) : undefined;
  const uploaded = await uploadImages(req.files || []);
  try {
    Object.assign(item, itemData({ ...req.body, ...(category ? { category } : {}) }, item));
    item.images = [...kept, ...uploaded];
    await item.save();
    await deleteImages(removed);
    res
      .status(200)
      .json({ success: true, message: 'Item report updated successfully', data: { item } });
  } catch (error) {
    await deleteImages(uploaded);
    throw error;
  }
});
const updateItemStatus = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.validatedParams.id);
  if (!item) throw new ApiError(404, 'Item not found');
  if (!canManage(req.user, item)) throw new ApiError(403, 'You can only update your own reports');
  if (!['admin', 'moderator'].includes(req.user.role) && req.body.status === 'removed') {
    throw new ApiError(403, 'Use delete to remove your report');
  }
  item.status = req.body.status;
  await item.save();
  res.status(200).json({ success: true, message: 'Item status updated', data: { item } });
});
const deleteItem = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.validatedParams.id);
  if (!item) throw new ApiError(404, 'Item not found');
  if (!canManage(req.user, item)) throw new ApiError(403, 'You can only delete your own reports');
  if (item.status === 'removed') throw new ApiError(404, 'Item not found');
  const images = item.images;
  item.status = 'removed';
  item.images = [];
  await item.save();
  await deleteImages(images);
  res.status(200).json({ success: true, message: 'Item report deleted successfully' });
});
const getMatches = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.validatedParams.itemId);
  if (!item) throw new ApiError(404, 'Item not found');
  if (!canManage(req.user, item))
    throw new ApiError(403, 'You can only view matches for your own reports');
  const terms = [...new Set(
    [item.title, item.description, ...(item.tags || [])]
      .join(' ')
      .toLowerCase()
      .replace(/[^\p{L}\p{N} ]/gu, ' ')
      .split(/\s+/)
      .filter((term) => term.length > 2),
  )].slice(0, 12);
  const termPattern = terms
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const candidateFilters = [{ category: item.category }];
  if (termPattern) {
    candidateFilters.push(
      { title: { $regex: termPattern, $options: 'i' } },
      { description: { $regex: termPattern, $options: 'i' } },
      { tags: { $in: terms } },
    );
  }
  const candidates = await Item.find({
    _id: { $ne: item.id },
    type: item.type === 'lost' ? 'found' : 'lost',
    status: 'active',
    createdBy: { $ne: req.user.id },
    $or: candidateFilters,
  })
    .populate('createdBy', 'name profileImage')
    .sort({ createdAt: -1 })
    .limit(500);
  const matches = candidates
    .map((candidate) => ({ item: publicItem(candidate), ...scoreMatch(item, candidate) }))
    .filter((match) => match.score >= 25)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  res.status(200).json({ success: true, data: { matches } });
});
module.exports = {
  createItem,
  listItems,
  getItem,
  myReports,
  updateItem,
  updateItemStatus,
  deleteItem,
  getMatches,
};
