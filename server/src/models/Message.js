const mongoose = require('mongoose');
const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    message: { type: String, required: true, trim: true, minlength: 1, maxlength: 3000 },
    readAt: Date,
  },
  { timestamps: true },
);
messageSchema.index({ conversation: 1, createdAt: 1 });
messageSchema.index({ receiver: 1, readAt: 1, createdAt: -1 });
module.exports = mongoose.models.Message || mongoose.model('Message', messageSchema);
