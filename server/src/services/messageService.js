const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const ApiError = require('../utils/ApiError');
function participantKey(a, b, relatedItemId) {
  return [...[String(a), String(b)].sort(), relatedItemId ? String(relatedItemId) : 'general'].join(
    ':',
  );
}
async function getConversationForUser(conversationId, userId) {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw new ApiError(404, 'Conversation not found');
  if (!conversation.participants.some((id) => String(id) === String(userId))) {
    throw new ApiError(403, 'You are not a participant in this conversation');
  }
  return conversation;
}
async function createMessage(conversation, senderId, text) {
  const receiver = conversation.participants.find((id) => String(id) !== String(senderId));
  const message = await Message.create({
    conversation: conversation.id,
    sender: senderId,
    receiver,
    message: text,
  });
  conversation.lastMessage = message.id;
  conversation.lastMessageAt = message.createdAt;
  await conversation.save();
  return message.populate('sender', 'name profileImage');
}
module.exports = { participantKey, getConversationForUser, createMessage };
