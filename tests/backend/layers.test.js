// Seed script and the map layers API (/api/layers/*)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const request = require('supertest');
const { startTestApp, stopTestApp, runSeedScript, BACKEND_DIR } = require('../helpers/setup');

const { LAYER_FILES } = require(path.join(BACKEND_DIR, 'src', 'models', 'mapLayers'));

// How many features each source file has; the database must end up with the same
const expectedCount = (name) => {
  const file = path.join(BACKEND_DIR, 'data', 'layers', LAYER_FILES[name]);
  return JSON.parse(fs.readFileSync(file, 'utf8')).features.length;
};

let app;
let mongoose;

before(async () => {
  ({ app, mongoose } = await startTestApp());
  // An old admin hotspot in the old collection name, to check it gets moved
  await mongoose.connection.db.collection('floodhotspots').insertOne({ hotspotId: 'OLD-1', location: 'Old spot' });
  const seed = runSeedScript();
  assert.equal(seed.code, 0, `seed script failed:\n${seed.output}`);
});
after(stopTestApp);

describe('Seed script', () => {
  it('fills every layer table with all features from its file', async () => {
    for (const name of Object.keys(LAYER_FILES)) {
      const count = await mongoose.connection.db.collection(name).countDocuments();
      assert.equal(count, expectedCount(name), `${name} count`);
    }
  });

  it('stores the design calculator data', async () => {
    const doc = await mongoose.connection.db.collection('appconfigs').findOne({ key: 'design_calculator' });
    assert.ok(doc?.value?.rainEvents?.length > 0);
  });

  it('renames the old floodhotspots table to admin_flood_hotspots, keeping its data', async () => {
    const names = (await mongoose.connection.db.listCollections().toArray()).map((c) => c.name);
    assert.ok(!names.includes('floodhotspots'));
    const moved = await mongoose.connection.db.collection('admin_flood_hotspots').findOne({ hotspotId: 'OLD-1' });
    assert.ok(moved, 'old admin hotspot kept');
  });

  it('never creates duplicates when run again', async () => {
    const again = runSeedScript(['--only=valleys']);
    assert.equal(again.code, 0, again.output);
    const count = await mongoose.connection.db.collection('valleys').countDocuments();
    assert.equal(count, expectedCount('valleys'));
  });

  it('dry run writes nothing and reports counts', () => {
    const dry = runSeedScript(['--dry-run', '--only=watersheds']);
    assert.equal(dry.code, 0, dry.output);
    assert.match(dry.output, /dry-run\] watersheds/);
  });
});

describe('GET /api/layers/:name', () => {
  for (const name of Object.keys(LAYER_FILES)) {
    it(`returns the ${name} layer as GeoJSON`, async () => {
      const res = await request(app).get(`/api/layers/${name}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.type, 'FeatureCollection');
      assert.equal(res.body.features.length, expectedCount(name));
      const first = res.body.features[0];
      assert.equal(first.type, 'Feature');
      assert.ok(first.geometry?.type, 'feature has a geometry');
    });
  }

  it('keeps features in the same order as the source file', async () => {
    const file = JSON.parse(fs.readFileSync(path.join(BACKEND_DIR, 'data', 'layers', LAYER_FILES.flood_hotspots), 'utf8'));
    const res = await request(app).get('/api/layers/flood_hotspots');
    assert.deepEqual(res.body.features[0].properties, file.features[0].properties);
    assert.deepEqual(res.body.features.at(-1).properties, file.features.at(-1).properties);
  });

  it('returns 404 for a layer that does not exist', async () => {
    const res = await request(app).get('/api/layers/not_a_layer');
    assert.equal(res.status, 404);
  });

  it('compresses responses (gzip) when the browser allows it', async () => {
    const res = await request(app).get('/api/layers/gba_wards').set('Accept-Encoding', 'gzip');
    assert.equal(res.headers['content-encoding'], 'gzip');
  });
});
