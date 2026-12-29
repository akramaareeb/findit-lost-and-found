const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Item = require('../models/Item');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const {
  participantKey,
  getConversationForUser,
  createMessage,
} = require('../services/messageService');
const { createNotificationSafe } = require('../services/notificationService');

const createConversation = asyncHandler(async (req, res) => {
  const { participantId, relatedItemId, message } = req.body;
  if (String(participantId) === String(req.user.id))
    throw new ApiError(400, 'You cannot message yourself');
  const participant = await User.findById(participantId);
  if (!participant || !participant.isActive) throw new ApiError(404, 'User not found');
  if (relatedItemId) {
    const item = await Item.findById(relatedItemId);
    if (!item) throw new ApiError(404, 'Related item not found');
    const parties = [String(req.user.id), String(participantId)];
    if (!parties.includes(String(item.createdBy))) {
      throw new ApiError(403, 'Related-item conversations must include the item reporter');
    }
  }
  const key = participantKey(req.user.id, participantId, relatedItemId);
  let conversation = await Conversation.findOne({ participantKey: key });
  let createdConversation = false;
  if (!conversation) {
    try {
      conversation = await Conversation.create({
        participants: [req.user.id, participantId],
        participantKey: key,
        relatedItem: relatedItemId,
      });
      createdConversation = true;
    } catch (error) {
      if (error?.code !== 11000) throw error;
      conversation = await Conversation.findOne({ participantKey: key });
      if (!conversation) throw error;
    }
  }
  let createdMessage = null;
  if (message && createdConversation) {
    createdMessage = await createMessage(conversation, req.user.id, message);
    await createNotificationSafe({
      recipient: participantId,
      type: 'message',
      title: 'New message',
      message: `${req.user.name} sent you a message.`,
      relatedResource: { resourceType: 'conversation', resourceId: conversation.id },
    });
  }
  await conversation.populate('participants', 'name profileImage role');
  await conversation.populate('relatedItem', 'title type category status images');
  res.status(createdConversation ? 201 : 200).json({
    success: true,
    data: { conversation, message: createdMessage, created: createdConversation },
  });
});
const listConversations = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({ participants: req.user.id })
    .populate('participants', 'name profileImage role')
    .populate('relatedItem', 'title type category status images')
    .populate('lastMessage')
    .sort({ lastMessageAt: -1, updatedAt: -1 });
  const data = await Promise.all(
    conversations.map(async (conversation) => ({
      ...conversation.toJSON(),
      unreadCount: await Message.countDocuments({
        conversation: conversation.id,
        receiver: req.user.id,
        readAt: { $exists: false },
      }),
    })),
  );
  res.status(200).json({ success: true, data: { conversations: data } });
});
const getMessages = asyncHandler(async (req, res) => {
  const conversation = await getConversationForUser(req.validatedParams.id, req.user.id);
  const limit = req.validatedQuery?.limit || 50;
  const filter = { conversation: conversation.id };
  if (req.validatedQuery?.before) {
    const beforeMessage = await Message.findOne({
      _id: req.validatedQuery.before,
      conversation: conversation.id,
    }).select('createdAt');
    if (!beforeMessage) throw new ApiError(404, 'Message cursor not found');
    filter.$or = [
      { createdAt: { $lt: beforeMessage.createdAt } },
      { createdAt: beforeMessage.createdAt, _id: { $lt: beforeMessage.id } },
    ];
  }
  const latestFirst = await Message.find(filter)
    .populate('sender', 'name profileImage')
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1);
  const hasMore = latestFirst.length > limit;
  const page = latestFirst.slice(0, limit);
  const unreadIds = page
    .filter((message) => String(message.receiver) === String(req.user.id) && !message.readAt)
    .map((message) => message.id);
  if (unreadIds.length) {
    await Message.updateMany({ _id: { $in: unreadIds } }, { readAt: new Date() });
    const readAt = new Date();
    page.forEach((message) => {
      if (unreadIds.includes(message.id)) message.readAt = readAt;
    });
  }
  const messages = page.reverse();
  res.status(200).json({
    success: true,
    data: {
      conversation,
      messages,
      pagination: { hasMore, nextCursor: hasMore ? messages[0]?.id : null, limit },
    },
  });
});
const sendMessage = asyncHandler(async (req, res) => {
  const conversation = await getConversationForUser(req.validatedParams.id, req.user.id);
  const message = await createMessage(conversation, req.user.id, req.body.message);
  const receiver = conversation.participants.find((id) => String(id) !== String(req.user.id));
  await createNotificationSafe({
    recipient: receiver,
    type: 'message',
    title: 'New message',
    message: `${req.user.name} sent you a message.`,
    relatedResource: { resourceType: 'conversation', resourceId: conversation.id },
  });
  req.app.get('io')?.to(`conversation:${conversation.id}`).emit('message:new', message);
  res.status(201).json({ success: true, data: { message } });
});
module.exports = { createConversation, listConversations, getMessages, sendMessage };
