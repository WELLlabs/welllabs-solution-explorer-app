// Login, register, "who am I", logout and tour progress (/api/auth/*)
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

const newFunder = {
  name: 'Test Funder',
  email: 'funder@example.com',
  password: 'Passw0rd!',
  persona: 'funder',
  phone: '9999999999',
};

describe('Register', () => {
  it('creates a funder account and logs them in', async () => {
    const res = await request(app).post('/api/auth/register').send(newFunder);
    assert.equal(res.status, 201);
    assert.equal(res.body.role, 'Funder');
    assert.equal(res.body.email, 'funder@example.com');
    assert.ok(!('password' in res.body), 'password must never be returned');
    assert.match(String(res.headers['set-cookie']), /token=/, 'login cookie is set');
  });

  it('gives a consultant (designer) account the Consultant role', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...newFunder, email: 'designer@example.com', persona: 'designer' });
    assert.equal(res.status, 201);
    assert.equal(res.body.role, 'Consultant');
  });

  it('refuses an email that is already registered', async () => {
    await request(app).post('/api/auth/register').send(newFunder);
    const res = await request(app).post('/api/auth/register').send(newFunder);
    assert.equal(res.status, 400);
    assert.match(res.body.message, /already registered/);
  });
});

describe('Login', () => {
  beforeEach(() => createUser({ email: 'funder@example.com', password: 'Passw0rd!', role: 'Funder', persona: 'funder' }));

  it('works with the right email, password and role', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'funder@example.com', password: 'Passw0rd!', persona: 'funder' });
    assert.equal(res.status, 200);
    assert.equal(res.body.role, 'Funder');
    assert.match(String(res.headers['set-cookie']), /token=/);
  });

  it('ignores upper-case letters in the email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'Funder@Example.com', password: 'Passw0rd!', persona: 'funder' });
    assert.equal(res.status, 200);
  });

  it('refuses a wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'funder@example.com', password: 'wrong', persona: 'funder' });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, 'Invalid email or password');
  });

  it('refuses logging in under a different role', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'funder@example.com', password: 'Passw0rd!', persona: 'designer' });
    assert.equal(res.status, 401);
    assert.match(res.body.message, /No account found/);
  });

  it('refuses an email that does not exist', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'Passw0rd!', persona: 'funder' });
    assert.equal(res.status, 401);
  });
});

describe('Session', () => {
  beforeEach(() => createUser({ email: 'funder@example.com', password: 'Passw0rd!' }));

  // An agent keeps cookies between requests, like a browser
  const loggedInAgent = async () => {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/login')
      .send({ email: 'funder@example.com', password: 'Passw0rd!', persona: 'funder' });
    assert.equal(res.status, 200);
    return agent;
  };

  it('/me refuses a visitor who is not logged in', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
  });

  it('/me returns the logged-in user', async () => {
    const agent = await loggedInAgent();
    const res = await agent.get('/api/auth/me');
    assert.equal(res.status, 200);
    assert.equal(res.body.email, 'funder@example.com');
  });

  it('logout clears the login cookie', async () => {
    const agent = await loggedInAgent();
    const res = await agent.post('/api/auth/logout');
    assert.equal(res.status, 200);
    assert.match(String(res.headers['set-cookie']), /token=;/);
    const me = await agent.get('/api/auth/me');
    assert.equal(me.status, 401, 'no longer logged in after logout');
  });

  it('remembers which tour the user finished', async () => {
    const agent = await loggedInAgent();
    const res = await agent.post('/api/auth/tour-completed').send({ tourId: 'funder-map-v1' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.seenTours, ['funder-map-v1']);
    const me = await agent.get('/api/auth/me');
    assert.deepEqual(me.body.seenTours, ['funder-map-v1']);
  });

  it('refuses a malformed tour id', async () => {
    const agent = await loggedInAgent();
    const res = await agent.post('/api/auth/tour-completed').send({ tourId: 'DROP TABLE;' });
    assert.equal(res.status, 400);
  });
});
