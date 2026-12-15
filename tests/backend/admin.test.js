// Admin-only routes must refuse everyone except admins
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { startTestApp, stopTestApp, clearDatabase, createUser } = require('../helpers/setup');

let app;

before(async () => {
  ({ app } = await startTestApp());
});
after(stopTestApp);
beforeEach(clearDatabase);

const loginAs = async (email, persona) => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password: 'Passw0rd!', persona });
  assert.equal(res.status, 200, `login as ${email} should work`);
  return agent;
};

describe('Admin protection', () => {
  beforeEach(async () => {
    await createUser({ email: 'admin@example.com', role: 'Admin', persona: 'admin' });
    await createUser({ email: 'funder@example.com', role: 'Funder', persona: 'funder' });
  });

  it('refuses the user list to a visitor who is not logged in', async () => {
    const res = await request(app).get('/api/auth/users');
    assert.equal(res.status, 401);
  });

  it('refuses the user list to a normal user', async () => {
    const funder = await loginAs('funder@example.com', 'funder');
    const res = await funder.get('/api/auth/users');
    assert.equal(res.status, 403);
  });

  it('gives the user list to an admin (everyone except the admin asking)', async () => {
    const adminUser = await loginAs('admin@example.com', 'admin');
    const res = await adminUser.get('/api/auth/users');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((u) => u.email), ['funder@example.com']);
    assert.ok(res.body.every((u) => !('password' in u)), 'passwords never returned');
  });

  it('refuses admin user changes to a normal user', async () => {
    const funder = await loginAs('funder@example.com', 'funder');
    const res = await funder.delete('/api/auth/users/000000000000000000000000');
    assert.equal(res.status, 403);
  });
});
