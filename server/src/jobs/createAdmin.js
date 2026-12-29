const User = require('../models/User');
const { connectDatabase, disconnectDatabase } = require('../config/database');
async function createAdmin() {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD before running this script');
  }
  await connectDatabase();
  const email = ADMIN_EMAIL.toLowerCase();
  let user = await User.findOne({ email }).select('+password +refreshTokens');
  if (user) {
    user.name = ADMIN_NAME;
    user.password = ADMIN_PASSWORD;
    user.passwordChangedAt = new Date();
    user.refreshTokens = [];
    user.role = 'admin';
    user.isActive = true;
    user.isEmailVerified = true;
    await user.save();
  } else {
    user = await User.create({
      name: ADMIN_NAME,
      email,
      password: ADMIN_PASSWORD,
      role: 'admin',
      isEmailVerified: true,
    });
  }
  console.log(`Admin ready: ${user.email}`);
  await disconnectDatabase();
}
if (require.main === module)
  createAdmin().catch(async (error) => {
    console.error(error.message);
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  });
module.exports = { createAdmin };
