const mongoose = require('mongoose');

/**
 * Flood hotspots added by an admin (Admin → Data layers → Flooding hotspots).
 * Stored in the `admin_flood_hotspots` collection, separate from the seeded
 * `flood_hotspots` collection. The map shows both together.
 */
const adminFloodHotspotSchema = new mongoose.Schema({
  hotspotId: { type: String, required: true, unique: true },
  location: { type: String, required: true },
  zone: { type: String, default: '' },
  vulnerabilityLevel: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
  vulnerabilityMeasure: { type: String, default: '' },
  remarks: { type: String, default: '' },
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  geo: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: [Number],
  },
}, { timestamps: true });

module.exports = mongoose.model('AdminFloodHotspot', adminFloodHotspotSchema, 'admin_flood_hotspots');
