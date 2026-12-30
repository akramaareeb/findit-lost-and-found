const express = require('express');
const controller = require('../controllers/userController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const validators = require('../validators/authValidators');
const { uploadProfileImage } = require('../middleware/upload');
const router = express.Router();
router.use(authenticate);
router.get('/profile', controller.getProfile);
router.patch('/profile', validate(validators.updateProfileSchema), controller.updateProfile);
router.patch('/profile-image', uploadProfileImage, controller.updateProfileImage);
router.delete('/profile-image', controller.removeProfileImage);
router.patch(
  '/change-password',
  validate(validators.changePasswordSchema),
  controller.changePassword,
);
router.delete('/profile', controller.deleteMyAccount);
router.get('/sessions', controller.listSessions);
router.delete('/sessions/others', controller.revokeOtherSessions);
router.delete('/sessions/:id', controller.revokeSession);
module.exports = router;
