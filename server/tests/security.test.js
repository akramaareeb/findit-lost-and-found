const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Notification = require('../src/models/Notification');

let mongo;
async function registerAgent(email, name = 'Security User') {
  const agent = request.agent(app);
  const response = await agent
    .post('/api/v1/auth/register')
    .send({ name, email, password: 'StrongPass123' });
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
    longitude: 78.4867,
    latitude: 17.385,
    dateLostOrFound: new Date().toISOString(),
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

describe('security and privacy boundaries', () => {
  it('does not expose exact item coordinates in public responses', async () => {
    const owner = await registerAgent('geo-owner@example.com', 'Geo Owner');
    const created = await owner.agent
      .post('/api/v1/items')
      .set('x-csrf-token', owner.csrf)
      .send(itemPayload());
    expect(created.status).toBe(201);

    const list = await request(app).get('/api/v1/items');
    expect(list.status).toBe(200);
    expect(list.body.data.items[0].location.geo).toBeUndefined();

    const detail = await request(app).get(`/api/v1/items/${created.body.data.item._id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.item.location.geo).toBeUndefined();
  });

  it('blocks outsiders from reviewing claims and reading notifications', async () => {
    const owner = await registerAgent('claim-owner@example.com', 'Claim Owner');
    const claimant = await registerAgent('claimant@example.com', 'Claimant');
    const outsider = await registerAgent('claim-outsider@example.com', 'Outsider');
    const item = await owner.agent
      .post('/api/v1/items')
      .set('x-csrf-token', owner.csrf)
      .send(itemPayload());
    const claim = await claimant.agent
      .post('/api/v1/claims')
      .set('x-csrf-token', claimant.csrf)
      .send({
        itemId: item.body.data.item._id,
        description: 'This appears to be my lost wallet.',
        proofDetails: 'My college ID ends with 4321.',
      });
    expect(claim.status).toBe(201);

    const review = await outsider.agent
      .patch(`/api/v1/claims/${claim.body.data.claim._id}/status`)
      .set('x-csrf-token', outsider.csrf)
      .send({ status: 'approved' });
    expect(review.status).toBe(403);

    const notification = await Notification.findOne({ recipient: owner.user._id });
    const markRead = await outsider.agent
      .patch(`/api/v1/notifications/${notification.id}/read`)
      .set('x-csrf-token', outsider.csrf);
    expect(markRead.status).toBe(404);
  });

  it('validates report targets and related-item conversation parties', async () => {
    const owner = await registerAgent('report-owner@example.com', 'Report Owner');
    const first = await registerAgent('report-first@example.com', 'First');
    const second = await registerAgent('report-second@example.com', 'Second');
    const item = await owner.agent
      .post('/api/v1/items')
      .set('x-csrf-token', owner.csrf)
      .send(itemPayload());

    const missingReport = await first.agent
      .post('/api/v1/reports')
      .set('x-csrf-token', first.csrf)
      .send({
        targetType: 'item',
        targetId: new mongoose.Types.ObjectId().toString(),
        reason: 'Suspicious listing',
      });
    expect(missingReport.status).toBe(404);

    const unrelatedConversation = await first.agent
      .post('/api/v1/conversations')
      .set('x-csrf-token', first.csrf)
      .send({ participantId: second.user._id, relatedItemId: item.body.data.item._id });
    expect(unrelatedConversation.status).toBe(403);
  });

  it('treats admin search text literally instead of as a regular expression', async () => {
    const admin = await registerAgent('search-admin@example.com', 'Search Admin');
    await User.updateOne({ email: 'search-admin@example.com' }, { role: 'admin' });
    const response = await admin.agent.get('/api/v1/admin/users?search=%5B');
    expect(response.status).toBe(200);
    expect(response.body.data.users).toHaveLength(0);
  });
});
