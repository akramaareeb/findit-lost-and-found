const express = require('express');
const { itemRouter, matchRouter } = require('./itemRoutes');
const features = require('./featureRoutes');
const router = express.Router();
router.get('/health', (req, res) =>
  res.status(200).json({ success: true, message: 'FindIt API is running', data: { status: 'ok' } }),
);
router.get('/categories', require('../controllers/categoryController').listCategories);
router.use('/auth', require('./authRoutes'));
router.use('/users', require('./userRoutes'));
router.use('/items', itemRouter);
router.use('/matches', matchRouter);
router.use('/claims', features.claimRouter);
router.use('/conversations', features.conversationRouter);
router.use('/notifications', features.notificationRouter);
router.use('/reports', features.reportRouter);
router.use('/admin', features.adminRouter);
module.exports = router;
