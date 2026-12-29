const User = require('../models/User');
const Item = require('../models/Item');
const Claim = require('../models/Claim');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const { participantKey } = require('../services/messageService');
const { connectDatabase, disconnectDatabase } = require('../config/database');

const DEMO_USERS = [
  { key: 'loser', name: 'Demo Loser', email: 'demo.loser@findit.local', phone: '9000000001' },
  { key: 'finder', name: 'Demo Finder', email: 'demo.finder@findit.local', phone: '9000000002' },
];

function daysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
}

function validateDemoPassword(password) {
  if (
    !password ||
    password.length < 8 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password)
  ) {
    throw new Error(
      'DEMO_PASSWORD must be at least 8 characters and include uppercase, lowercase and a number',
    );
  }
}

async function upsertDemoUser(definition, password) {
  let user = await User.findOne({ email: definition.email }).select('+password +refreshTokens');
  if (!user) user = new User({ email: definition.email });
  user.name = definition.name;
  user.phone = definition.phone;
  user.password = password;
  user.passwordChangedAt = new Date();
  user.refreshTokens = [];
  user.role = 'user';
  user.isActive = true;
  user.isEmailVerified = true;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();
  return user;
}

async function upsertDemoItem(definition, owner) {
  let item = await Item.findOne({
    createdBy: owner._id,
    title: definition.title,
    type: definition.type,
  });
  if (!item) item = new Item({ createdBy: owner._id, title: definition.title, type: definition.type });
  Object.assign(item, definition, { createdBy: owner._id, status: 'active' });
  await item.save();
  return item;
}

async function seedDemo({ password = process.env.DEMO_PASSWORD } = {}) {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refusing to seed demo accounts in production without ALLOW_DEMO_SEED=true');
  }
  validateDemoPassword(password);

  const users = {};
  for (const definition of DEMO_USERS) {
    users[definition.key] = await upsertDemoUser(definition, password);
  }

  const itemDefinitions = [
    {
      owner: 'loser',
      title: 'Black leather wallet',
      description:
        'Black leather wallet with bank cards and a metro card inside. It has a small silver zip and was lost near the main station entrance.',
      category: 'Wallets',
      type: 'lost',
      location: {
        label: 'Hyderabad Railway Station main entrance',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
      },
      dateLostOrFound: daysAgo(2),
      tags: ['black', 'leather', 'wallet', 'metro-card'],
    },
    {
      owner: 'finder',
      title: 'Black leather wallet found',
      description:
        'Found a black leather wallet with bank cards, a metro card and a small silver zip near the main station entrance.',
      category: 'Wallets',
      type: 'found',
      location: {
        label: 'Hyderabad Railway Station main entrance',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
      },
      dateLostOrFound: daysAgo(1),
      tags: ['black', 'leather', 'wallet', 'metro-card'],
    },
    {
      owner: 'loser',
      title: 'Blue backpack with laptop sleeve',
      description:
        'Blue backpack with a padded laptop sleeve, notebook and charging cable. Lost near the college bus stop.',
      category: 'Bags',
      type: 'lost',
      location: {
        label: 'College bus stop, Nanded',
        city: 'Nanded',
        state: 'Maharashtra',
        country: 'India',
      },
      dateLostOrFound: daysAgo(3),
      tags: ['blue', 'backpack', 'laptop'],
    },
    {
      owner: 'finder',
      title: 'Set of house keys',
      description:
        'Found a set of three house keys with a red keychain near the metro ticket counter.',
      category: 'Keys',
      type: 'found',
      location: {
        label: 'Metro ticket counter, Bengaluru',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
      },
      dateLostOrFound: daysAgo(1),
      tags: ['keys', 'red-keychain'],
    },
    {
      owner: 'loser',
      title: 'Black smartphone',
      description:
        'Black smartphone with a clear cover and a small scratch near the camera. Lost during an auto ride in Pune.',
      category: 'Mobile Phones',
      type: 'lost',
      location: {
        label: 'FC Road, Pune',
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
      },
      dateLostOrFound: daysAgo(4),
      tags: ['black', 'smartphone', 'clear-cover'],
    },
    {
      owner: 'finder',
      title: 'Silver wrist watch',
      description:
        'Found a silver wrist watch with a metal strap near the library reading room entrance.',
      category: 'Watches',
      type: 'found',
      location: {
        label: 'Central Library, Hyderabad',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
      },
      dateLostOrFound: daysAgo(2),
      tags: ['silver', 'watch', 'metal-strap'],
    },
  ];

  const items = [];
  for (const { owner, ...definition } of itemDefinitions) {
    items.push(await upsertDemoItem(definition, users[owner]));
  }
  const foundWallet = items[1];

  let claim = await Claim.findOne({ item: foundWallet._id, claimant: users.loser._id });
  if (!claim) claim = new Claim({ item: foundWallet._id, claimant: users.loser._id });
  claim.owner = users.finder._id;
  claim.description = 'This looks like my black leather wallet lost near the station entrance.';
  claim.proofDetails =
    'Demo proof: the wallet has a silver zip, a metro card and my bank card inside.';
  claim.status = 'pending';
  await claim.save();

  const key = participantKey(users.loser._id, users.finder._id, foundWallet._id);
  let conversation = await Conversation.findOne({ participantKey: key });
  if (!conversation) {
    conversation = await Conversation.create({
      participants: [users.loser._id, users.finder._id],
      participantKey: key,
      relatedItem: foundWallet._id,
    });
  }

  const demoMessages = [
    {
      sender: users.loser,
      receiver: users.finder,
      message: 'Hello, I think the black wallet you found may be mine. I have submitted a claim.',
    },
    {
      sender: users.finder,
      receiver: users.loser,
      message: 'Hello, please share one private detail from inside the wallet so I can verify it.',
    },
  ];
  for (const demoMessage of demoMessages) {
    const exists = await Message.exists({
      conversation: conversation._id,
      sender: demoMessage.sender._id,
      message: demoMessage.message,
    });
    if (!exists) {
      const message = await Message.create({
        conversation: conversation._id,
        sender: demoMessage.sender._id,
        receiver: demoMessage.receiver._id,
        message: demoMessage.message,
      });
      conversation.lastMessage = message._id;
      conversation.lastMessageAt = message.createdAt;
    }
  }
  await conversation.save();

  const notifications = [
    {
      recipient: users.finder._id,
      type: 'claim_received',
      title: 'New claim received',
      message: 'Demo Loser submitted a claim for the black leather wallet.',
      relatedResource: { resourceType: 'claim', resourceId: claim._id },
    },
    {
      recipient: users.loser._id,
      type: 'match_found',
      title: 'Possible match found',
      message: 'A found black leather wallet may match your lost report.',
      relatedResource: { resourceType: 'item', resourceId: foundWallet._id },
    },
  ];
  for (const notification of notifications) {
    const exists = await Notification.exists({
      recipient: notification.recipient,
      title: notification.title,
      'relatedResource.resourceId': notification.relatedResource.resourceId,
    });
    if (!exists) await Notification.create(notification);
  }

  return {
    users: DEMO_USERS.map(({ name, email }) => ({ name, email })),
    itemCount: items.length,
    claimStatus: claim.status,
  };
}

async function run() {
  await connectDatabase();
  try {
    const result = await seedDemo();
    console.log(
      `Demo ready: ${result.users.map((user) => user.email).join(', ')}; ${result.itemCount} items; claim ${result.claimStatus}`,
    );
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  run().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { seedDemo, DEMO_USERS };
