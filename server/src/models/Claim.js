const mongoose = require('mongoose');
const { CLAIM_STATUSES } = require('../constants');
const claimSchema = new mongoose.Schema(
  {
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
    claimant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    proofDetails: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: CLAIM_STATUSES, default: 'pending', index: true },
  },
  { timestamps: true },
);
claimSchema.index(
  { item: 1, claimant: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
);
module.exports = mongoose.models.Claim || mongoose.model('Claim', claimSchema);
