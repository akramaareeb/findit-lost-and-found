const mongoose = require('mongoose');
const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    relatedResource: {
      resourceType: { type: String, trim: true, maxlength: 80 },
      resourceId: { type: mongoose.Schema.Types.ObjectId },
    },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
module.exports = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
