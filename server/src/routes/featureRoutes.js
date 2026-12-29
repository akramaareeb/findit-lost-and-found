const express = require('express');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const validators = require('../validators/featureValidators');
const claimController = require('../controllers/claimController');
const notificationController = require('../controllers/notificationController');
const messageController = require('../controllers/messageController');
const reportController = require('../controllers/reportController');
const adminController = require('../controllers/adminController');
const categoryController = require('../controllers/categoryController');
const { ROLES } = require('../constants');

const claimRouter = express.Router();
claimRouter.use(authenticate);
claimRouter.post('/', validate(validators.createClaimSchema), claimController.createClaim);
claimRouter.get('/my-claims', claimController.myClaims);
claimRouter.get('/received', claimController.receivedClaims);
claimRouter.patch(
  '/:id/status',
  validate(validators.claimStatusSchema),
  claimController.updateClaimStatus,
);

const notificationRouter = express.Router();
notificationRouter.use(authenticate);
notificationRouter.get('/', validate(validators.listNotificationsSchema), notificationController.listNotifications);
notificationRouter.patch('/read-all', notificationController.markAllRead);
notificationRouter.patch(
  '/:id/read',
  validate(validators.idSchema),
  notificationController.markRead,
);

const conversationRouter = express.Router();
conversationRouter.use(authenticate);
conversationRouter.get('/', messageController.listConversations);
conversationRouter.post(
  '/',
  validate(validators.createConversationSchema),
  messageController.createConversation,
);
conversationRouter.get(
  '/:id/messages',
  validate(validators.listMessagesSchema),
  messageController.getMessages,
);
conversationRouter.post(
  '/:id/messages',
  validate(validators.sendMessageSchema),
  messageController.sendMessage,
);

const reportRouter = express.Router();
reportRouter.post(
  '/',
  authenticate,
  validate(validators.createReportSchema),
  reportController.createReport,
);

const adminRouter = express.Router();
adminRouter.use(authenticate, authorize(ROLES.ADMIN, ROLES.MODERATOR));
adminRouter.get('/dashboard', adminController.dashboard);
adminRouter.get('/categories', adminController.categories);
adminRouter.post(
  '/categories',
  authorize(ROLES.ADMIN),
  validate(validators.createCategorySchema),
  categoryController.createCategory,
);
adminRouter.delete(
  '/categories/:name',
  authorize(ROLES.ADMIN),
  validate(validators.categoryNameSchema),
  categoryController.deleteCategory,
);
adminRouter.get(
  '/users',
  authorize(ROLES.ADMIN),
  validate(validators.adminListSchema),
  adminController.listUsers,
);
adminRouter.patch(
  '/users/:id/status',
  authorize(ROLES.ADMIN),
  validate(validators.adminUserStatusSchema),
  adminController.updateUserStatus,
);
adminRouter.patch(
  '/users/:id/role',
  authorize(ROLES.ADMIN),
  validate(validators.adminUserRoleSchema),
  adminController.updateUserRole,
);
adminRouter.delete(
  '/users/:id',
  authorize(ROLES.ADMIN),
  validate(validators.idSchema),
  adminController.deleteUser,
);
adminRouter.get('/items', validate(validators.adminListSchema), adminController.listItems);
adminRouter.delete('/items/:id', validate(validators.idSchema), adminController.deleteItem);
adminRouter.get('/claims', validate(validators.adminListSchema), adminController.listClaims);
adminRouter.get('/reports', validate(validators.adminListSchema), adminController.listReports);
adminRouter.patch(
  '/reports/:id/status',
  validate(validators.adminReportStatusSchema),
  adminController.updateReportStatus,
);

module.exports = { claimRouter, notificationRouter, conversationRouter, reportRouter, adminRouter };
