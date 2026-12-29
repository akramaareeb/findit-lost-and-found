const Item = require('../models/Item');
const { connectDatabase, disconnectDatabase } = require('../config/database');
async function cleanupExpiredItems(days = 180) {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const result = await Item.updateMany(
    { status: 'active', createdAt: { $lt: cutoff } },
    { status: 'expired' },
  );
  return result.modifiedCount;
}
if (require.main === module) {
  connectDatabase()
    .then(() => cleanupExpiredItems())
    .then(async (count) => {
      console.log(`Expired ${count} old active item reports`);
      await disconnectDatabase();
    })
    .catch(async (error) => {
      console.error(error.message);
      await disconnectDatabase().catch(() => {});
      process.exit(1);
    });
}
module.exports = { cleanupExpiredItems };
