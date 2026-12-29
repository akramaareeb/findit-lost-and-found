const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const { hashToken, createOpaqueToken } = require('../src/utils/tokens');

let mongo;
const validUser = { name: 'Akrama Areeb', email: 'akrama@example.com', password: 'StrongPass123' };

function cookieValue(response, name) {
  const cookies = response.headers['set-cookie'] || [];
  const cookie = cookies.find((item) => item.startsWith(`${name}=`));
  return cookie ? cookie.split(';')[0].split('=').slice(1).join('=') : null;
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

describe('authentication and authorization', () => {
  it('registers a user, hashes the password and sets secure session cookies', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({ ...validUser, role: 'admin' });
    expect(response.status).toBe(400); // strict validation rejects client-supplied role

    const created = await request(app).post('/api/v1/auth/register').send(validUser);
    expect(created.status).toBe(201);
    expect(created.body.data.user.role).toBe('user');
    expect(created.body.data.user.password).toBeUndefined();
    expect(cookieValue(created, 'access_token')).toBeTruthy();
    expect(cookieValue(created, 'refresh_token')).toBeTruthy();

    const stored = await User.findOne({ email: validUser.email }).select('+password');
    expect(stored.password).not.toBe(validUser.password);
    expect(stored.password.startsWith('$2')).toBe(true);
  });

  it('rejects duplicate email and invalid login credentials', async () => {
    await request(app).post('/api/v1/auth/register').send(validUser);
    const duplicate = await request(app).post('/api/v1/auth/register').send(validUser);
    expect(duplicate.status).toBe(409);
    const invalid = await request(app).post('/api/v1/auth/login').send({ email: validUser.email, password: 'WrongPass123' });
    expect(invalid.status).toBe(401);
    expect(invalid.body.message).toBe('Invalid email or password');
  });

  it('protects /auth/me and allows the logged-in user', async () => {
    const agent = request.agent(app);
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);
    await agent.post('/api/v1/auth/register').send(validUser);
    const me = await agent.get('/api/v1/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(validUser.email);
  });

  it('requires CSRF token for cookie-authenticated profile updates', async () => {
    const agent = request.agent(app);
    const registered = await agent.post('/api/v1/auth/register').send(validUser);
    const blocked = await agent.patch('/api/v1/users/profile').send({ name: 'Updated Name' });
    expect(blocked.status).toBe(403);
    const updated = await agent.patch('/api/v1/users/profile')
      .set('x-csrf-token', registered.body.data.csrfToken)
      .send({ name: 'Updated Name' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.user.name).toBe('Updated Name');
  });

  it('rotates refresh tokens and detects reuse', async () => {
    const agent = request.agent(app);
    const registered = await agent.post('/api/v1/auth/register').send(validUser);
    const oldRefresh = cookieValue(registered, 'refresh_token');
    const refreshed = await agent.post('/api/v1/auth/refresh')
      .set('x-csrf-token', registered.body.data.csrfToken);
    expect(refreshed.status).toBe(200);

    const reuse = await request(app).post('/api/v1/auth/refresh')
      .set('Cookie', [`refresh_token=${oldRefresh}`, `csrf_token=${refreshed.body.data.csrfToken}`])
      .set('x-csrf-token', refreshed.body.data.csrfToken);
    expect(reuse.status).toBe(409);
    await User.updateOne(
      { email: validUser.email, 'refreshTokens.tokenHash': hashToken(oldRefresh) },
      { $set: { 'refreshTokens.$.rotatedAt': new Date(Date.now() - 60000) } },
    );
    const staleReuse = await request(app).post('/api/v1/auth/refresh')
      .set('Cookie', [
        `refresh_token=${oldRefresh}`,
        `csrf_token=${refreshed.body.data.csrfToken}`,
      ])
      .set('x-csrf-token', refreshed.body.data.csrfToken);
    expect(staleReuse.status).toBe(401);
  });

  it('enforces admin-only authorization from the database role', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send(validUser);
    expect((await agent.get('/api/v1/admin/dashboard')).status).toBe(403);
    await User.updateOne({ email: validUser.email }, { role: 'admin' });
    const dashboard = await agent.get('/api/v1/admin/dashboard');
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.stats.users).toBe(1);
  });

  it('resets a password with an expiring single-use token', async () => {
    await request(app).post('/api/v1/auth/register').send(validUser);
    const { token, tokenHash } = createOpaqueToken();
    await User.updateOne({ email: validUser.email }, {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: new Date(Date.now() + 60 * 1000),
    });
    const reset = await request(app).post(`/api/v1/auth/reset-password/${token}`).send({ password: 'NewStrong123' });
    expect(reset.status).toBe(200);
    const reuse = await request(app).post(`/api/v1/auth/reset-password/${token}`).send({ password: 'Another123' });
    expect(reuse.status).toBe(400);
    const login = await request(app).post('/api/v1/auth/login').send({ email: validUser.email, password: 'NewStrong123' });
    expect(login.status).toBe(200);
    expect(hashToken(token)).toBe(tokenHash);
  });
});
