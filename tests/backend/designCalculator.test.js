// Design calculator runoff (/api/design-calculator/runoff)
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const request = require('supertest');
const { startTestApp, stopTestApp, BACKEND_DIR } = require('../helpers/setup');

const data = require(path.join(BACKEND_DIR, 'src', 'data', 'designCalculator.json'));

let app;

before(async () => {
  ({ app } = await startTestApp());
});
after(stopTestApp);

describe('Design calculator', () => {
  it('calculates runoff for a known sub-catchment and rain event', async () => {
    // fid 0 with "1 Inch Rain": 0.5311 × 41,801.11 m² × 25.4 mm / 1000 = 563.89 m³
    const res = await request(app).get('/api/design-calculator/runoff?fid=0&event=1in');
    assert.equal(res.status, 200);
    assert.equal(res.body.runoffM3, 563.89);
    assert.equal(res.body.label, '1 Inch Rain');
  });

  it('works for every rain event', async () => {
    for (const event of data.rainEvents) {
      const res = await request(app).get(`/api/design-calculator/runoff?fid=0&event=${event.id}`);
      assert.equal(res.status, 200, `event ${event.id}`);
      assert.ok(res.body.runoffM3 > 0);
    }
  });

  it('gives more runoff for heavier rain', async () => {
    const get = async (id) =>
      (await request(app).get(`/api/design-calculator/runoff?fid=0&event=${id}`)).body.runoffM3;
    const sorted = [...data.rainEvents].sort((a, b) => a.rainfallMm - b.rainfallMm);
    const values = [];
    for (const e of sorted) values.push(await get(e.id));
    assert.deepEqual(values, [...values].sort((a, b) => a - b));
  });

  it('refuses an unknown rain event', async () => {
    const res = await request(app).get('/api/design-calculator/runoff?fid=0&event=nope');
    assert.equal(res.status, 400);
  });

  it('refuses an unknown sub-catchment', async () => {
    const res = await request(app).get('/api/design-calculator/runoff?fid=999999&event=1in');
    assert.equal(res.status, 400);
  });
});
