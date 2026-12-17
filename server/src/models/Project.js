const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    projectName: { type: String, required: true, trim: true, maxlength: 150 },
    projectCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 30 },
    siteAddress: { type: String, trim: true, maxlength: 300 },
    clientName: { type: String, trim: true, maxlength: 150 },
    assignedEngineers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    status: { type: String, enum: ['active', 'on_hold', 'completed'], default: 'active', index: true },
    startDate: Date,
    endDate: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

projectSchema.index({ projectCode: 1 }, { unique: true });

module.exports = mongoose.model('Project', projectSchema);
