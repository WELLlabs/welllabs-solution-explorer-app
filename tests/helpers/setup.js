/**
 * Shared setup for the backend tests.
 *
 * Every test file gets its own temporary, empty MongoDB (mongodb-memory-server).
 * It runs on this machine, starts empty and is deleted when the file finishes,
 * so the tests NEVER touch the real database in backend/.env.
 */
const path = require('path');
const { spawnSync } = require('child_process');
const { MongoMemoryServer } = require('mongodb-memory-server');

const BACKEND_DIR = path.join(__dirname, '..', '..', 'backend');

// Use the backend's own copy of mongoose, so the backend models share this connection
const mongoose = require(path.join(BACKEND_DIR, 'node_modules', 'mongoose'));

let mongod = null;

/** Start the temporary database, connect, and return the Express app. */
async function startTestApp() {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri('climate_solutions_test');

  // Safety net: only ever talk to the local temporary database
  if (!/^mongodb:\/\/127\.0\.0\.1:\d+\//.test(uri)) {
    throw new Error(`Refusing to run tests against a non-local database: ${uri}`);
  }

  // Set before the app loads, so nothing can fall back to backend/.env
  process.env.MONGO_URI = uri;
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-only-secret';
  process.env.ADMIN_EMAIL = 'admin@test.local';
  delete process.env.SMTP_HOST; // never send real emails from tests

  await mongoose.connect(uri);
  const app = require(path.join(BACKEND_DIR, 'server.js')); // loads routes only; it connects and listens only when run directly
  return { app, mongoose, uri };
}

/** Disconnect and delete the temporary database. */
async function stopTestApp() {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
  mongod = null;
}

/** Empty every collection, so each test starts from a clean database. */
async function clearDatabase() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

/** Run backend/scripts/seedLayers.js against the temporary database. */
function runSeedScript(args = []) {
  if (!process.env.MONGO_URI || !process.env.MONGO_URI.startsWith('mongodb://127.0.0.1:')) {
    throw new Error('runSeedScript called without the temporary test database');
  }
  const result = spawnSync(process.execPath, [path.join(BACKEND_DIR, 'scripts', 'seedLayers.js'), ...args], {
    cwd: BACKEND_DIR,
    env: { ...process.env }, // MONGO_URI here wins over backend/.env (dotenv never overrides)
    encoding: 'utf8',
  });
  return { code: result.status, output: `${result.stdout || ''}${result.stderr || ''}` };
}

/** Create a user directly in the database with a known password. */
async function createUser({ email, password = 'Passw0rd!', role = 'Funder', persona = 'funder', name = 'Test User' }) {
  const bcrypt = require(path.join(BACKEND_DIR, 'node_modules', 'bcryptjs'));
  const User = require(path.join(BACKEND_DIR, 'src', 'models', 'User'));
  const hashed = await bcrypt.hash(password, 4);
  return User.create({
    userId: `USR-TEST-${Math.floor(Math.random() * 1e6)}`,
    name,
    email,
    password: hashed,
    role,
    persona,
    authProvider: 'local',
    isProfileComplete: true,
  });
}

module.exports = { startTestApp, stopTestApp, clearDatabase, runSeedScript, createUser, BACKEND_DIR };
