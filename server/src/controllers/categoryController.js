const Category = require('../models/Category');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { ITEM_CATEGORIES } = require('../constants');

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function categoryNames() {
  const stored = await Category.find({}).sort({ name: 1 }).select('name isActive');
  const inactive = new Set(
    stored.filter((category) => !category.isActive).map((category) => category.name.toLowerCase()),
  );
  const names = new Map();
  for (const name of ITEM_CATEGORIES) {
    if (!inactive.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  for (const category of stored) {
    if (category.isActive) names.set(category.name.toLowerCase(), category.name);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

async function assertActiveCategory(name) {
  const categories = await categoryNames();
  const match = categories.find((category) => category.toLowerCase() === String(name).toLowerCase());
  if (!match) throw new ApiError(400, 'Choose an active category');
  return match;
}

const listCategories = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { categories: await categoryNames() } });
});

const createCategory = asyncHandler(async (req, res) => {
  const name = req.body.name.trim();
  const existing = await Category.findOne({ name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } });
  if (existing) {
    const wasActive = existing.isActive;
    existing.name = name;
    existing.isActive = true;
    await existing.save();
    return res.status(wasActive ? 200 : 201).json({
      success: true,
      message: wasActive ? 'Category already exists' : 'Category reactivated',
      data: { category: existing },
    });
  }
  const category = await Category.create({ name, isActive: true });
  return res.status(201).json({ success: true, message: 'Category created', data: { category } });
});

const deleteCategory = asyncHandler(async (req, res) => {
  const name = req.validatedParams.name.trim();
  const known = [...ITEM_CATEGORIES, ...(await categoryNames())].some(
    (category) => category.toLowerCase() === name.toLowerCase(),
  );
  if (!known) throw new ApiError(404, 'Category not found');
  const category = await Category.findOneAndUpdate(
    { name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } },
    { $set: { name, isActive: false } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  res.status(200).json({ success: true, message: 'Category deactivated', data: { category } });
});

module.exports = { listCategories, createCategory, deleteCategory, categoryNames, assertActiveCategory };
