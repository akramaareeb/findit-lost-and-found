const mongoose = require('mongoose');
const env = require('./env');

async function connectDatabase(uri = env.MONGODB_URI) {
  if (!uri) throw new Error('MONGODB_URI must be configured');
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return mongoose.connection;
}
async function disconnectDatabase() {
  await mongoose.disconnect();
}
module.exports = { connectDatabase, disconnectDatabase };
