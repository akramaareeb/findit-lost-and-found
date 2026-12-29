const multer = require('multer');
const ApiError = require('../utils/ApiError');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter(req, file, callback) {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      return callback(new ApiError(400, 'Only JPG, PNG, GIF or WebP images are allowed'));
    }
    return callback(null, true);
  },
});

function handleUploadError(error, next, messages = {}) {
  if (!error) return next();
  if (error instanceof ApiError) return next(error);
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(400, messages.fileSize || 'Each image must be 5 MB or smaller'));
    }
    if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      return next(
        new ApiError(400, messages.fileCount || 'Too many images or an unexpected image field'),
      );
    }
    return next(new ApiError(400, 'The uploaded image could not be processed'));
  }
  return next(error);
}

function uploadItemImages(req, res, next) {
  upload.array('images', 5)(req, res, (error) =>
    handleUploadError(error, next, {
      fileSize: 'Each image must be 5 MB or smaller',
      fileCount: 'Maximum 5 images allowed',
    }),
  );
}

function uploadProfileImage(req, res, next) {
  upload.single('profileImage')(req, res, (error) =>
    handleUploadError(error, next, {
      fileSize: 'Profile image must be 5 MB or smaller',
      fileCount: 'Upload only one profile image',
    }),
  );
}

module.exports = { uploadItemImages, uploadProfileImage };
