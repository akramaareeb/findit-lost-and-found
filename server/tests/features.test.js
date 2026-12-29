const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Item = require('../src/models/Item');

let mongo;
async function registerAgent(email, name = 'Test User') {
  const agent = request.agent(app);
  const response = await agent.post('/api/v1/auth/register').send({ name, email, password: 'StrongPass123' });
  return { agent, csrf: response.body.data.csrfToken, user: response.body.data.user };
}
function itemPayload(overrides = {}) {
  return {
    title: 'Black leather wallet', description: 'Black leather wallet with cards inside',
    category: 'Wallets', type: 'found', locationLabel: 'Hyderabad Railway Station',
    city: 'Hyderabad', state: 'Telangana', country: 'India',
    dateLostOrFound: new Date().toISOString(), tags: 'black,leather,wallet', ...overrides,
  };
}
beforeAll(async () => { mongo = await MongoMemoryServer.create(); await mongoose.connect(mongo.getUri()); });
afterEach(async () => { await mongoose.connection.db.dropDatabase(); });
afterAll(async () => { await mongoose.disconnect(); await mongo.stop(); });

describe('items, matching, claims, messages and admin', () => {
  it('creates, searches and protects item reports', async () => {
    const owner = await registerAgent('owner@example.com', 'Owner');
    const other = await registerAgent('other@example.com', 'Other');
    const created = await owner.agent.post('/api/v1/items').set('x-csrf-token', owner.csrf).send(itemPayload());
    expect(created.status).toBe(201);
    const itemId = created.body.data.item._id;
    const list = await request(app).get('/api/v1/items?search=wallet&category=Wallets&type=found&city=Hyderabad');
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);
    const forbidden = await other.agent.patch(`/api/v1/items/${itemId}`).set('x-csrf-token', other.csrf).send({ title: 'Changed title' });
    expect(forbidden.status).toBe(403);
    const updated = await owner.agent.patch(`/api/v1/items/${itemId}`).set('x-csrf-token', owner.csrf).send({ title: 'Black wallet found' });
    expect(updated.status).toBe(200);
  });

  it('rejects fake image uploads by content validation', async () => {
    const owner = await registerAgent('upload@example.com', 'Uploader');
    const response = await owner.agent.post('/api/v1/items').set('x-csrf-token', owner.csrf)
      .field(itemPayload())
      .attach('images', Buffer.from('not an image'), { filename: 'fake.png', contentType: 'image/png' });
    expect(response.status).toBe(400);
    expect(await Item.countDocuments()).toBe(0);
  });

  it('suggests matches and completes a private claim flow', async () => {
    const finder = await registerAgent('finder@example.com', 'Finder');
    const loser = await registerAgent('loser@example.com', 'Loser');
    const found = await finder.agent.post('/api/v1/items').set('x-csrf-token', finder.csrf).send(itemPayload());
    const lost = await loser.agent.post('/api/v1/items').set('x-csrf-token', loser.csrf)
      .send(itemPayload({ type: 'lost', title: 'Lost black wallet' }));
    const matches = await loser.agent.get(`/api/v1/matches/${lost.body.data.item._id}`);
    expect(matches.status).toBe(200);
    expect(matches.body.data.matches[0].score).toBeGreaterThanOrEqual(70);
    expect(matches.body.data.matches[0].reasons.length).toBeGreaterThan(0);

    const claim = await loser.agent.post('/api/v1/claims').set('x-csrf-token', loser.csrf).send({
      itemId: found.body.data.item._id,
      description: 'This looks like my wallet lost at the station.',
      proofDetails: 'It contains my college ID ending with 4321.',
    });
    expect(claim.status).toBe(201);
    const received = await finder.agent.get('/api/v1/claims/received');
    expect(received.body.data.claims).toHaveLength(1);
    const approved = await finder.agent.patch(`/api/v1/claims/${claim.body.data.claim._id}/status`)
      .set('x-csrf-token', finder.csrf).send({ status: 'approved' });
    expect(approved.status).toBe(200);
    const item = await Item.findById(found.body.data.item._id);
    expect(item.status).toBe('returned');
    const notifications = await loser.agent.get('/api/v1/notifications');
    expect(notifications.body.data.unreadCount).toBeGreaterThan(0);
  });

  it('keeps conversations private to participants and tracks read messages', async () => {
    const first = await registerAgent('first@example.com', 'First');
    const second = await registerAgent('second@example.com', 'Second');
    const outsider = await registerAgent('outsider@example.com', 'Outsider');
    const created = await first.agent.post('/api/v1/conversations').set('x-csrf-token', first.csrf)
      .send({ participantId: second.user._id, message: 'Hello, is this your wallet?' });
    expect(created.status).toBe(201);
    const conversationId = created.body.data.conversation._id;
    expect((await outsider.agent.get(`/api/v1/conversations/${conversationId}/messages`)).status).toBe(403);
    const messages = await second.agent.get(`/api/v1/conversations/${conversationId}/messages`);
    expect(messages.status).toBe(200);
    expect(messages.body.data.messages).toHaveLength(1);
    expect(messages.body.data.messages[0].readAt).toBeTruthy();
  });

  it('allows admin moderation and blocks normal users', async () => {
    const admin = await registerAgent('admin@example.com', 'Admin');
    const normal = await registerAgent('normal@example.com', 'Normal');
    await User.updateOne({ email: 'admin@example.com' }, { role: 'admin' });
    expect((await normal.agent.get('/api/v1/admin/users')).status).toBe(403);
    const users = await admin.agent.get('/api/v1/admin/users');
    expect(users.status).toBe(200);
    expect(users.body.data.users).toHaveLength(2);
    const suspended = await admin.agent.patch(`/api/v1/admin/users/${normal.user._id}/status`)
      .set('x-csrf-token', admin.csrf).send({ isActive: false });
    expect(suspended.status).toBe(200);
    expect((await normal.agent.get('/api/v1/auth/me')).status).toBe(403);
  });
});
