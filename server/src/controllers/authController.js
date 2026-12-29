const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const { setAuthCookies, clearAuthCookies } = require('../utils/tokens');

const meta = (req) => ({ device: req.get('user-agent') || 'Unknown device', ip: req.ip });
function sendSession(res, statusCode, message, result) {
  const csrfToken = setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(statusCode).json({ success: true, message, data: { user: result.user, csrfToken } });
}
const registerStart = asyncHandler(async (req, res) => {
  await authService.registerStart(req.body);
  res.status(200).json({
    success: true,
    message: 'Verification code sent to your email',
  });
});
const registerVerify = asyncHandler(async (req, res) => {
  const result = await authService.registerVerify(req.body.email, req.body.otp, meta(req));
  sendSession(res, 201, 'Account created successfully', result);
});
const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body.email, req.body.password, meta(req));
  sendSession(res, 200, 'Logged in successfully', result);
});
const refresh = asyncHandler(async (req, res) => {
  const result = await authService.refresh(req.cookies?.refresh_token);
  sendSession(res, 200, 'Session refreshed', result);
});
const logout = asyncHandler(async (req, res) => {
  await authService.logout(req.user.id, req.cookies?.refresh_token);
  clearAuthCookies(res);
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});
const forgotPassword = asyncHandler(async (req, res) => {
  await authService.forgotPassword(req.body.email);
  res.status(200).json({
    success: true,
    message: 'If an account exists for this email, a password reset link has been sent',
  });
});
const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.validatedParams.token, req.body.password);
  clearAuthCookies(res);
  res
    .status(200)
    .json({ success: true, message: 'Password reset successfully. Please log in again' });
});
const verifyEmail = asyncHandler(async (req, res) => {
  await authService.verifyEmail(req.validatedParams.token);
  res.status(200).json({ success: true, message: 'Email verified successfully' });
});
const resendVerification = asyncHandler(async (req, res) => {
  const result = await authService.resendVerification(req.user.id);
  res.status(200).json({
    success: true,
    message: result.alreadyVerified
      ? 'Email is already verified'
      : 'Verification email sent. Please check your inbox',
  });
});
const me = asyncHandler(async (req, res) => {
  res.status(200).json({ success: true, data: { user: req.user } });
});
module.exports = {
  registerStart,
  registerVerify,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  me,
};
