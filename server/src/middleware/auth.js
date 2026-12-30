const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/tokens');

const authenticate = asyncHandler(async (req, res, next) => {
  const bearer = req.get('authorization');
  const token =
    req.cookies?.access_token || (bearer?.startsWith('Bearer ') ? bearer.slice(7) : null);
  if (!token) throw new ApiError(401, 'Authentication required');
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new ApiError(401, 'Invalid or expired access token');
  }
  const user = await User.findById(payload.sub).select('+refreshTokens');
  if (!user) throw new ApiError(401, 'User no longer exists');
  if (!user.isActive) throw new ApiError(403, 'Account is suspended');
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
    throw new ApiError(401, 'Password was changed. Please log in again');
  }
  if (payload.sid) {
    const session = (user.refreshTokens || []).find((t) => t.sid === payload.sid);
    if (!session || session.expiresAt <= new Date()) {
      throw new ApiError(401, 'This device was logged out. Please log in again');
    }
  }
  req.user = user;
  next();
});
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required'));
    if (!roles.includes(req.user.role))
      return next(new ApiError(403, 'You do not have permission to perform this action'));
    return next();
  };
}
module.exports = { authenticate, authorize };
