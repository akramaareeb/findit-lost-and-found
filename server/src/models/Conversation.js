const mongoose = require('mongoose');
const conversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      required: true,
      validate: [
        (v) => v.length === 2 && String(v[0]) !== String(v[1]),
        'A conversation needs two different participants',
      ],
    },
    participantKey: { type: String, required: true, unique: true, index: true },
    relatedItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', index: true },
    lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
    lastMessageAt: Date,
  },
  { timestamps: true },
);
conversationSchema.index({ participants: 1, lastMessageAt: -1 });
module.exports = mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);
