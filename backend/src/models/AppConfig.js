const mongoose = require('mongoose');

/**
 * Key/value app data that is a single object rather than a list,
 * e.g. key "design_calculator" holds rain events, coefficients and catchments.
 */
const appConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed, required: true },
  source: { type: String, default: '' },
}, { timestamps: true, minimize: false });

module.exports = mongoose.model('AppConfig', appConfigSchema);
