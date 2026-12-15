const mongoose = require('mongoose');

/**
 * Map layers, one MongoDB collection per layer. Each document is one GeoJSON
 * feature from that layer's file in backend/data/layers.
 * Filled by scripts/seedLayers.js.
 *
 *   collection name        source file
 *   ---------------------  -----------------------------
 *   flood_hotspots         flood_hotspots.json
 *   flood_risk_map         flood_risk_map.json
 *   gba_wards              gba_wards.json
 *   gba_corporations       gba_corporations.json
 *   bengaluru_assembly     bengaluru_assembly_const.json
 *   watersheds             delineated_watersheds.json
 *   subcatchments          subcatchments2km.json
 *   valleys                valleys.json
 *
 * Admin-added hotspots live separately in `admin_flood_hotspots` (AdminFloodHotspot.js).
 */
const LAYER_FILES = {
  flood_hotspots: 'flood_hotspots.json',
  flood_risk_map: 'flood_risk_map.json',
  gba_wards: 'gba_wards.json',
  gba_corporations: 'gba_corporations.json',
  bengaluru_assembly: 'bengaluru_assembly_const.json',
  watersheds: 'delineated_watersheds.json',
  subcatchments: 'subcatchments2km.json',
  valleys: 'valleys.json',
};

const makeSchema = () => {
  const schema = new mongoose.Schema({
    featureIndex: { type: Number, required: true, unique: true }, // position in the source file, keeps the original order
    properties: { type: mongoose.Schema.Types.Mixed, default: {} },
    geometry: {
      type: { type: String, required: true },
      coordinates: { type: mongoose.Schema.Types.Mixed, required: true },
    },
    source: { type: String, default: '' }, // file it was seeded from
  }, { timestamps: true, minimize: false });
  return schema;
};

// collection name → Mongoose model, e.g. LAYER_MODELS.gba_wards.find()
const LAYER_MODELS = Object.fromEntries(
  Object.keys(LAYER_FILES).map((name) => {
    const modelName = `Layer_${name}`;
    const model = mongoose.models[modelName] || mongoose.model(modelName, makeSchema(), name);
    return [name, model];
  }),
);

module.exports = { LAYER_FILES, LAYER_MODELS };
