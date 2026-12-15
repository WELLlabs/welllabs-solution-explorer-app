/**
 * Seed map layers and app config into MongoDB.
 *
 *   node scripts/seedLayers.js --dry-run         # read files and print counts, no DB writes
 *   node scripts/seedLayers.js                   # write every layer
 *   node scripts/seedLayers.js --only=gba_wards  # write one layer (comma-separate for more)
 *
 * Writes to the database in MONGO_URI (backend/.env, or the server's env).
 * Each layer is replaced as a whole, so running it again never duplicates data.
 *
 * Collections:
 *   one collection per map layer (flood_hotspots, flood_risk_map, gba_wards, ...),
 *   one document per GeoJSON feature. See src/models/mapLayers.js for the list.
 *   appconfigs  one document per key (design calculator data)
 *
 * Also renames the old `floodhotspots` collection to `admin_flood_hotspots`
 * if it still exists, so admin-added hotspots are kept.
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const { LAYER_FILES, LAYER_MODELS } = require('../src/models/mapLayers');
const AppConfig = require('../src/models/AppConfig');

const LAYERS_DIR = path.join(__dirname, '../data/layers');

const LAYERS = LAYER_FILES; // collection name → file in backend/data/layers

const CONFIGS = {
  design_calculator: path.join(__dirname, '../src/data/designCalculator.json'),
};

const BATCH = 500;

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const onlyArg = args.find((a) => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice('--only='.length).split(',').filter(Boolean) : null;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const loadLayer = (name, file) => {
  const geo = readJson(path.join(LAYERS_DIR, file));
  const features = Array.isArray(geo.features) ? geo.features : [];
  const docs = features
    .map((f, i) => ({
      featureIndex: i,
      properties: f.properties || {},
      geometry: f.geometry,
      source: file,
    }))
    .filter((d) => d.geometry && d.geometry.type && d.geometry.coordinates);
  return { docs, skipped: features.length - docs.length };
};

async function seedLayer(name, file) {
  const { docs, skipped } = loadLayer(name, file);
  const note = skipped ? ` (${skipped} without geometry skipped)` : '';
  if (dryRun) {
    console.log(`  [dry-run] ${name.padEnd(20)} ${String(docs.length).padStart(5)} features from ${file}${note}`);
    return docs.length;
  }
  const Model = LAYER_MODELS[name];
  await Model.syncIndexes();
  await Model.deleteMany({});
  for (let i = 0; i < docs.length; i += BATCH) {
    await Model.insertMany(docs.slice(i, i + BATCH), { ordered: true });
  }
  console.log(`  ✓ ${name.padEnd(20)} ${String(docs.length).padStart(5)} features${note}`);
  return docs.length;
}

async function seedConfig(key, file) {
  const value = readJson(file);
  const source = path.basename(file);
  if (dryRun) {
    console.log(`  [dry-run] ${key.padEnd(20)} config from ${source}`);
    return;
  }
  await AppConfig.findOneAndUpdate({ key }, { key, value, source }, { upsert: true });
  console.log(`  ✓ ${key.padEnd(20)} config`);
}

// One-time move: admin hotspots used to be in `floodhotspots`
async function renameOldAdminHotspots() {
  const db = mongoose.connection.db;
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  if (!names.includes('floodhotspots')) return;
  if (names.includes('admin_flood_hotspots')) {
    const oldCount = await db.collection('floodhotspots').countDocuments();
    const newCount = await db.collection('admin_flood_hotspots').countDocuments();
    if (oldCount === 0) {
      await db.collection('floodhotspots').drop();
      console.log('  ✓ removed empty old collection floodhotspots');
      return;
    }
    if (newCount > 0) {
      console.warn(`  ! both floodhotspots (${oldCount}) and admin_flood_hotspots (${newCount}) have data; left both alone, merge them by hand`);
      return;
    }
    // The new backend created an empty admin_flood_hotspots (indexes) before this ran
    await db.collection('admin_flood_hotspots').drop();
  }
  await db.collection('floodhotspots').rename('admin_flood_hotspots');
  console.log('  ✓ renamed collection floodhotspots → admin_flood_hotspots');
}

async function main() {
  const layerNames = only ? only.filter((n) => LAYERS[n]) : Object.keys(LAYERS);
  const configKeys = only ? only.filter((k) => CONFIGS[k]) : Object.keys(CONFIGS);
  const unknown = only ? only.filter((n) => !LAYERS[n] && !CONFIGS[n]) : [];
  if (unknown.length) {
    throw new Error(`Unknown name(s): ${unknown.join(', ')}. Known: ${[...Object.keys(LAYERS), ...Object.keys(CONFIGS)].join(', ')}`);
  }

  if (!dryRun) {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set');
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 45000 });
    const { host, name } = mongoose.connection;
    console.log(`Connected to database "${name}" on ${host}`);
    await AppConfig.syncIndexes();
    await renameOldAdminHotspots();
  }

  console.log(dryRun ? 'Dry run, nothing is written:' : 'Seeding:');
  let total = 0;
  for (const name of layerNames) total += await seedLayer(name, LAYERS[name]);
  for (const key of configKeys) await seedConfig(key, CONFIGS[key]);
  console.log(`Done. ${total} features in ${layerNames.length} layer(s), ${configKeys.length} config(s).`);
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
