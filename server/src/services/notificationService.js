const Notification = require('../models/Notification');

async function createNotification({ recipient, type, title, message, relatedResource }) {
  if (!recipient) return null;
  return Notification.create({ recipient, type, title, message, relatedResource });
}

async function createNotificationSafe(payload) {
  try {
    return await createNotification(payload);
  } catch (error) {
    console.error('Notification could not be created:', error.message);
    return null;
  }
}

module.exports = { createNotification, createNotificationSafe };
