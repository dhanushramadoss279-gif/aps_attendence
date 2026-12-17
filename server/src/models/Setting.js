const mongoose = require('mongoose');

// Single-document collection holding company-wide configuration
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    companyName: { type: String, default: 'APS Fabrication', maxlength: 150 },
    companyAddress: { type: String, default: '', maxlength: 300 },
    standardHours: { type: Number, default: 8, min: 1, max: 16 },
    // How much of a working day a Half Day counts as (0.5 = half a day)
    halfDayCredit: { type: Number, default: 0.5, min: 0, max: 1 },
    // Maximum regular hours allowed on a Half Day
    halfDayMaxHours: { type: Number, default: 4, min: 0, max: 16 },
    maxOvertimeHours: { type: Number, default: 8, min: 0, max: 16 },
    // Engineers may correct their workers' records up to this many days after the date (0 = same day only)
    engineerEditWindowDays: { type: Number, default: 3, min: 0, max: 31 },
  },
  { timestamps: true }
);

settingSchema.statics.get = async function get() {
  let s = await this.findOne({ key: 'global' }).lean();
  if (!s) s = (await this.create({ key: 'global' })).toObject();
  return s;
};

module.exports = mongoose.model('Setting', settingSchema);
