const { z } = require('zod');
const { ITEM_TYPES, ITEM_STATUSES } = require('../constants');
const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid id');
const optionalText = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const itemBodyBase = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(10).max(3000),
    category: z.string().trim().min(2).max(60),
    type: z.enum(ITEM_TYPES),
    locationLabel: z.string().trim().min(2).max(200),
    city: optionalText(100),
    state: optionalText(100),
    country: optionalText(100),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    dateLostOrFound: z.coerce.date().refine((d) => d <= new Date(), 'Date cannot be in the future'),
    tags: z.union([z.string(), z.array(z.string())]).optional(),
    removeImageIds: z.union([z.string(), z.array(z.string())]).optional(),
  })
  .strict();
const coordinateRule = (v) => (v.longitude === undefined) === (v.latitude === undefined);
const itemBody = itemBodyBase.refine(coordinateRule, {
  message: 'Longitude and latitude must be provided together',
});
const createItemSchema = z.object({
  body: itemBody,
  query: z.object({}).optional(),
  params: z.object({}).optional(),
});
const updateItemSchema = z.object({
  body: itemBodyBase
    .partial()
    .refine(coordinateRule, { message: 'Longitude and latitude must be provided together' })
    .refine((v) => Object.keys(v).length > 0, 'Provide at least one field'),
  query: z.object({}).optional(),
  params: z.object({ id: objectId }).strict(),
});
const itemIdSchema = z.object({
  body: z.object({}).optional(),
  query: z.object({}).optional(),
  params: z.object({ id: objectId }).strict(),
});
const itemStatusSchema = z.object({
  body: z.object({ status: z.enum(ITEM_STATUSES) }).strict(),
  query: z.object({}).optional(),
  params: z.object({ id: objectId }).strict(),
});
const listItemsSchema = z.object({
  body: z.object({}).optional(),
  query: z
    .object({
      search: z.string().trim().max(120).optional(),
      category: z.string().trim().min(2).max(60).optional(),
      type: z.enum(ITEM_TYPES).optional(),
      city: z.string().trim().max(100).optional(),
      status: z.enum(ITEM_STATUSES).optional(),
      sort: z.enum(['newest', 'oldest', 'date-desc', 'date-asc']).default('newest'),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(12),
    })
    .strict(),
  params: z.object({}).optional(),
});
module.exports = {
  createItemSchema,
  updateItemSchema,
  itemIdSchema,
  itemStatusSchema,
  listItemsSchema,
  objectId,
};
