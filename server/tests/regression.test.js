const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Item = require('../src/models/Item');
const Message = require('../src/models/Message');
const Claim = require('../src/models/Claim');
const { seedDemo } = require('../src/jobs/seedDemo');

let mongo;
async function registerAgent(email, name = 'Regression User') {
  const agent = request.agent(app);
  const response = await agent
    .post('/api/v1/auth/register')
    .send({ name, email, phone: '9876543210', password: 'StrongPass123' });
  return { agent, csrf: response.body.data.csrfToken, user: response.body.data.user };
}
function itemPayload(overrides = {}) {
  return {
    title: 'Black leather wallet',
    description: 'Black leather wallet with cards inside',
    category: 'Wallets',
    type: 'found',
    locationLabel: 'Hyderabad Railway Station',
    city: 'Hyderabad',
    dateLostOrFound: new Date().toISOString(),
    tags: 'black,wallet',
    ...overrides,
  };
}

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});
afterEach(async () => {
  await mongoose.connection.db.dropDatabase();
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe('regression fixes', () => {
  it('merges custom categories with defaults and allows using them', async () => {
    const admin = await registerAgent('category-admin@example.com', 'Category Admin');
    await User.updateOne({ email: 'category-admin@example.com' }, { role: 'admin' });
    const created = await admin.agent
      .post('/api/v1/admin/categories')
      .set('x-csrf-token', admin.csrf)
      .send({ name: 'Pet Supplies' });
    expect(created.status).toBe(201);

    const categories = await request(app).get('/api/v1/categories');
    expect(categories.body.data.categories).toContain('Wallets');
    expect(categories.body.data.categories).toContain('Pet Supplies');

    const item = await admin.agent
      .post('/api/v1/items')
      .set('x-csrf-token', admin.csrf)
      .send(itemPayload({ category: 'Pet Supplies', title: 'Blue pet carrier' }));
    expect(item.status).toBe(201);

    const deactivated = await admin.agent
      .delete('/api/v1/admin/categories/Pet%20Supplies')
      .set('x-csrf-token', admin.csrf);
    expect(deactivated.status).toBe(200);
    const afterDelete = await request(app).get('/api/v1/categories');
    expect(afterDelete.body.data.categories).not.toContain('Pet Supplies');
    expect(afterDelete.body.data.categories).toContain('Wallets');

    const reactivated = await admin.agent
      .post('/api/v1/admin/categories')
      .set('x-csrf-token', admin.csrf)
      .send({ name: 'Pet Supplies' });
    expect(reactivated.status).toBe(201);
  });

  it('returns 400 for an unexpected upload field and clears profile phone', async () => {
    const user = await registerAgent('upload-regression@example.com', 'Upload User');
    const wrongField = await user.agent
      .patch('/api/v1/users/profile-image')
      .set('x-csrf-token', user.csrf)
      .attach('image', Buffer.from('fake'), { filename: 'fake.png', contentType: 'image/png' });
    expect(wrongField.status).toBe(400);

    const cleared = await user.agent
      .patch('/api/v1/users/profile')
      .set('x-csrf-token', user.csrf)
      .send({ phone: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.user.phone).toBeUndefined();
  });

  it('makes conversation creation idempotent without duplicate greetings', async () => {
    const first = await registerAgent('conversation-first@example.com', 'First');
    const second = await registerAgent('conversation-second@example.com', 'Second');
    const payload = { participantId: second.user._id, message: 'Hello about the item' };
    const created = await first.agent
      .post('/api/v1/conversations')
      .set('x-csrf-token', first.csrf)
      .send(payload);
    const repeated = await first.agent
      .post('/api/v1/conversations')
      .set('x-csrf-token', first.csrf)
      .send(payload);
    expect(created.status).toBe(201);
    expect(repeated.status).toBe(200);
    expect(repeated.body.data.created).toBe(false);
    expect(await Message.countDocuments()).toBe(1);
  });

  it('returns latest messages first page in chronological order with a cursor', async () => {
    const first = await registerAgent('messages-first@example.com', 'First');
    const second = await registerAgent('messages-second@example.com', 'Second');
    const conversation = await first.agent
      .post('/api/v1/conversations')
      .set('x-csrf-token', first.csrf)
      .send({ participantId: second.user._id, message: 'Message 1' });
    const conversationId = conversation.body.data.conversation._id;
    for (const message of ['Message 2', 'Message 3']) {
      await first.agent
        .post(`/api/v1/conversations/${conversationId}/messages`)
        .set('x-csrf-token', first.csrf)
        .send({ message });
    }
    const latest = await second.agent.get(
      `/api/v1/conversations/${conversationId}/messages?limit=2`,
    );
    expect(latest.body.data.messages.map((message) => message.message)).toEqual([
      'Message 2',
      'Message 3',
    ]);
    expect(latest.body.data.pagination.hasMore).toBe(true);
    const older = await second.agent.get(
      `/api/v1/conversations/${conversationId}/messages?limit=2&before=${latest.body.data.pagination.nextCursor}`,
    );
    expect(older.body.data.messages.map((message) => message.message)).toEqual(['Message 1']);
  });

  it('soft-deletes items and returns actionable validation details', async () => {
    const owner = await registerAgent('soft-delete@example.com', 'Owner');
    const created = await owner.agent
      .post('/api/v1/items')
      .set('x-csrf-token', owner.csrf)
      .send(itemPayload());
    const itemId = created.body.data.item._id;
    const deleted = await owner.agent
      .delete(`/api/v1/items/${itemId}`)
      .set('x-csrf-token', owner.csrf);
    expect(deleted.status).toBe(200);
    expect((await Item.findById(itemId)).status).toBe('removed');
    expect((await request(app).get(`/api/v1/items/${itemId}`)).status).toBe(404);
    const mine = await owner.agent.get('/api/v1/items/my-reports');
    expect(mine.body.data.items).toHaveLength(0);

    const invalid = await owner.agent
      .post('/api/v1/items')
      .set('x-csrf-token', owner.csrf)
      .send(itemPayload({ title: 'x' }));
    expect(invalid.status).toBe(400);
    expect(invalid.body.details[0].field).toBe('title');
  });

  it('seeds demo users, items, claim and chat idempotently', async () => {
    await seedDemo({ password: 'DemoPass123' });
    await seedDemo({ password: 'DemoPass123' });

    expect(await User.countDocuments({ email: /@findit\.local$/ })).toBe(2);
    expect(await Item.countDocuments()).toBe(6);
    expect(await Claim.countDocuments({ status: 'pending' })).toBe(1);
    expect(await Message.countDocuments()).toBe(2);
  });
});
