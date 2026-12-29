const { z } = require('zod');
const { objectId } = require('./itemValidators');
const empty = z.object({}).optional();
const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};
const createClaimSchema = z.object({
  body: z
    .object({
      itemId: objectId,
      description: z.string().trim().min(10).max(2000),
      proofDetails: z.string().trim().min(5).max(2000),
    })
    .strict(),
  query: empty,
  params: empty,
});
const claimStatusSchema = z.object({
  body: z.object({ status: z.enum(['approved', 'rejected', 'cancelled']) }).strict(),
  query: empty,
  params: z.object({ id: objectId }).strict(),
});
const idSchema = z.object({
  body: empty,
  query: empty,
  params: z.object({ id: objectId }).strict(),
});
const createConversationSchema = z.object({
  body: z
    .object({
      participantId: objectId,
      relatedItemId: objectId.optional(),
      message: z.string().trim().min(1).max(3000).optional(),
    })
    .strict(),
  query: empty,
  params: empty,
});
const sendMessageSchema = z.object({
  body: z.object({ message: z.string().trim().min(1).max(3000) }).strict(),
  query: empty,
  params: z.object({ id: objectId }).strict(),
});
const listMessagesSchema = z.object({
  body: empty,
  query: z
    .object({
      before: objectId.optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    })
    .strict(),
  params: z.object({ id: objectId }).strict(),
});
const listNotificationsSchema = z.object({
  body: empty,
  query: z.object({ ...pagination }).strict(),
  params: empty,
});
const createReportSchema = z.object({
  body: z
    .object({
      targetType: z.enum(['user', 'item', 'claim', 'message']),
      targetId: objectId,
      reason: z.string().trim().min(3).max(160),
      description: z.string().trim().max(2000).optional(),
    })
    .strict(),
  query: empty,
  params: empty,
});
const adminListSchema = z.object({
  body: empty,
  query: z
    .object({
      search: z.string().trim().max(120).optional(),
      status: z.enum(['active','recovered','returned','expired','removed','pending','approved','rejected','cancelled','open','reviewing','resolved','dismissed']).optional(),
      ...pagination,
    })
    .strict(),
  params: empty,
});
const adminUserStatusSchema = z.object({
  body: z.object({ isActive: z.boolean() }).strict(),
  query: empty,
  params: z.object({ id: objectId }).strict(),
});
const adminUserRoleSchema = z.object({
  body: z.object({ role: z.enum(['user', 'moderator', 'admin']) }).strict(),
  query: empty,
  params: z.object({ id: objectId }).strict(),
});
const adminReportStatusSchema = z.object({
  body: z.object({ status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']) }).strict(),
  query: empty,
  params: z.object({ id: objectId }).strict(),
});

const createCategorySchema = z.object({
  body: z.object({ name: z.string().trim().min(2).max(60) }).strict(),
  query: empty,
  params: empty,
});
const categoryNameSchema = z.object({
  body: empty,
  query: empty,
  params: z.object({ name: z.string().trim().min(2).max(60) }).strict(),
});
module.exports = {
  createCategorySchema,
  categoryNameSchema,
  createClaimSchema,
  claimStatusSchema,
  idSchema,
  createConversationSchema,
  sendMessageSchema,
  listMessagesSchema,
  listNotificationsSchema,
  createReportSchema,
  adminListSchema,
  adminUserStatusSchema,
  adminUserRoleSchema,
  adminReportStatusSchema,
};
