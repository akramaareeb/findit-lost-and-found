const express = require('express');
const controller = require('../controllers/authController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authLimiter, passwordResetLimiter } = require('../middleware/rateLimit');
const validators = require('../validators/authValidators');
const router = express.Router();
router.post('/register/start', authLimiter, validate(validators.registerSchema), controller.registerStart);
router.post('/register/verify', authLimiter, validate(validators.registerVerifySchema), controller.registerVerify);
router.post('/login', authLimiter, validate(validators.loginSchema), controller.login);
router.post('/refresh', authLimiter, controller.refresh);
router.post('/logout', authenticate, controller.logout);
router.post(
  '/forgot-password',
  passwordResetLimiter,
  validate(validators.forgotPasswordSchema),
  controller.forgotPassword,
);
router.post(
  '/reset-password/:token',
  passwordResetLimiter,
  validate(validators.resetPasswordSchema),
  controller.resetPassword,
);
router.get('/verify-email/:token', validate(validators.verifyEmailSchema), controller.verifyEmail);
router.post('/resend-verification', authLimiter, authenticate, controller.resendVerification);
router.get('/me', authenticate, controller.me);
module.exports = router;
