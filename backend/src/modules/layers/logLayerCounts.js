const { LAYER_MODELS } = require('../../models/mapLayers');

/**
 * Prints how many features each map layer table has, once at startup.
 * Shows in backend.log on the servers, so you can check a deploy seeded them.
 */
const logLayerCounts = async () => {
  try {
    const rows = await Promise.all(
      Object.entries(LAYER_MODELS).map(async ([name, Model]) => [name, await Model.estimatedDocumentCount()]),
    );
    const empty = rows.filter(([, n]) => n === 0).map(([name]) => name);
    console.log(`[layers] ${rows.map(([name, n]) => `${name}=${n}`).join(', ')}`);
    if (empty.length) {
      console.warn(`[layers] ⚠️ EMPTY: ${empty.join(', ')} — run "npm run seed:layers" for this database`);
    } else {
      console.log('[layers] ✅ all map layers have data');
    }
  } catch (err) {
    console.warn('[layers] could not count map layers:', err.message);
  }
};

module.exports = logLayerCounts;
