const { Server } = require('socket.io');
const cookie = require('cookie');
const env = require('../config/env');
const User = require('../models/User');
const { verifyAccessToken } = require('../utils/tokens');
const { getConversationForUser, createMessage } = require('../services/messageService');
const { createNotificationSafe } = require('../services/notificationService');

function initializeSockets(httpServer, app) {
  const io = new Server(httpServer, {
    cors: { origin: env.clientUrls, credentials: true },
    maxHttpBufferSize: 1e6,
  });
  const onlineUsers = new Map();
  io.use(async (socket, next) => {
    try {
      const cookies = cookie.parse(socket.handshake.headers.cookie || '');
      const bearer = socket.handshake.auth?.token;
      const token = cookies.access_token || bearer;
      if (!token) return next(new Error('Authentication required'));
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub);
      if (!user || !user.isActive) return next(new Error('Account is not active'));
      if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
        return next(new Error('Password was changed. Please log in again'));
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired access token'));
    }
  });
  io.on('connection', (socket) => {
    const userId = String(socket.user.id);
    onlineUsers.set(userId, (onlineUsers.get(userId) || 0) + 1);
    socket.join(`user:${userId}`);
    socket.emit('presence:update', { userId, online: true });
    let messageTimes = [];
    socket.on('conversation:join', async (conversationId, callback) => {
      try {
        await getConversationForUser(conversationId, socket.user.id);
        socket.join(`conversation:${conversationId}`);
        callback?.({ success: true });
      } catch (error) {
        callback?.({ success: false, message: error.message });
      }
    });
    socket.on('message:send', async (payload, callback) => {
      try {
        const { conversationId, message } = payload || {};
        const now = Date.now();
        messageTimes = messageTimes.filter((time) => now - time < 10000);
        if (messageTimes.length >= 20) throw new Error('Too many messages. Please slow down');
        if (typeof message !== 'string' || !message.trim() || message.length > 3000)
          throw new Error('Invalid message');
        messageTimes.push(now);
        const conversation = await getConversationForUser(conversationId, socket.user.id);
        const created = await createMessage(conversation, socket.user.id, message.trim());
        io.to(`conversation:${conversationId}`).emit('message:new', created);
        const receiver = conversation.participants.find((id) => String(id) !== userId);
        io.to(`user:${receiver}`).emit('notification:new', { type: 'message', conversationId });
        await createNotificationSafe({
          recipient: receiver,
          type: 'message',
          title: 'New message',
          message: `${socket.user.name} sent you a message.`,
          relatedResource: { resourceType: 'conversation', resourceId: conversation.id },
        });
        callback?.({ success: true, message: created });
      } catch (error) {
        callback?.({ success: false, message: error.message });
      }
    });
    socket.on('typing', async (payload) => {
      try {
        const { conversationId, isTyping } = payload || {};
        await getConversationForUser(conversationId, socket.user.id);
        socket
          .to(`conversation:${conversationId}`)
          .emit('typing', { conversationId, userId, isTyping: Boolean(isTyping) });
      } catch {
        /* ignore invalid typing events */
      }
    });
    socket.on('disconnect', () => {
      const count = (onlineUsers.get(userId) || 1) - 1;
      if (count <= 0) {
        onlineUsers.delete(userId);
      } else onlineUsers.set(userId, count);
    });
  });
  app.set('io', io);
  return io;
}
module.exports = { initializeSockets };
