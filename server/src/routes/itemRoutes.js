const express = require('express');
const controller = require('../controllers/itemController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { uploadItemImages } = require('../middleware/upload');
const validators = require('../validators/itemValidators');
const { z } = require('zod');
const router = express.Router();
router.get('/', validate(validators.listItemsSchema), controller.listItems);
router.get('/my-reports', authenticate, controller.myReports);
router.post(
  '/',
  authenticate,
  uploadItemImages,
  validate(validators.createItemSchema),
  controller.createItem,
);
router.get('/:id', validate(validators.itemIdSchema), controller.getItem);
router.patch(
  '/:id',
  authenticate,
  uploadItemImages,
  validate(validators.updateItemSchema),
  controller.updateItem,
);
router.delete('/:id', authenticate, validate(validators.itemIdSchema), controller.deleteItem);
router.patch(
  '/:id/status',
  authenticate,
  validate(validators.itemStatusSchema),
  controller.updateItemStatus,
);
const matchRouter = express.Router();
matchRouter.get(
  '/:itemId',
  authenticate,
  validate(
    z.object({
      body: z.object({}).optional(),
      query: z.object({}).optional(),
      params: z.object({ itemId: validators.objectId }).strict(),
    }),
  ),
  controller.getMatches,
);
module.exports = { itemRouter: router, matchRouter };
