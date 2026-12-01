const express = require('express');
const { LAYER_MODELS } = require('../../models/mapLayers');

const router = express.Router();

// Layers only change when scripts/seedLayers.js runs, so keep each one in memory
// for a few minutes instead of reading thousands of documents on every request.
const CACHE_MS = 5 * 60 * 1000;
const cache = new Map(); // name → { at, body }

// GET /api/layers  → names of the available layers
router.get('/', (req, res) => {
  res.json(Object.keys(LAYER_MODELS));
});

// GET /api/layers/:name  → the layer as a GeoJSON FeatureCollection (public)
router.get('/:name', async (req, res) => {
  const { name } = req.params;
  const Model = LAYER_MODELS[name];
  if (!Model) return res.status(404).json({ message: `Unknown layer "${name}"` });

  try {
    const hit = cache.get(name);
    if (!hit || Date.now() - hit.at > CACHE_MS) {
      const docs = await Model.find({}, { _id: 0, properties: 1, geometry: 1 })
        .sort({ featureIndex: 1 })
        .lean();
      const body = JSON.stringify({
        type: 'FeatureCollection',
        name,
        features: docs.map((d) => ({ type: 'Feature', properties: d.properties || {}, geometry: d.geometry })),
      });
      cache.set(name, { at: Date.now(), body });
    }
    res.set('Cache-Control', 'public, max-age=300');
    res.type('application/json').send(cache.get(name).body);
  } catch (error) {
    console.error(`Failed to load layer ${name}:`, error.message);
    res.status(500).json({ message: `Server error loading layer "${name}"` });
  }
});

module.exports = router;
