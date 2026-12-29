const mongoose = require('mongoose');
const { ITEM_TYPES, ITEM_STATUSES } = require('../constants');

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const itemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, required: true, trim: true, minlength: 10, maxlength: 3000 },
    category: { type: String, required: true, trim: true, minlength: 2, maxlength: 60, index: true },
    type: { type: String, enum: ITEM_TYPES, required: true, index: true },
    images: {
      type: [imageSchema],
      default: [],
      validate: [(v) => v.length <= 5, 'Maximum 5 images allowed'],
    },
    location: {
      label: { type: String, required: true, trim: true, maxlength: 200 },
      city: { type: String, trim: true, maxlength: 100 },
      state: { type: String, trim: true, maxlength: 100 },
      country: { type: String, trim: true, maxlength: 100 },
      geo: {
        type: { type: String, enum: ['Point'] },
        coordinates: {
          type: [Number],
          validate: [
            (v) => !v || v.length === 0 || v.length === 2,
            'Coordinates must be [longitude, latitude]',
          ],
        },
      },
    },
    dateLostOrFound: { type: Date, required: true, index: true },
    status: { type: String, enum: ITEM_STATUSES, default: 'active', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tags: { type: [String], default: [], index: true },
  },
  { timestamps: true },
);

itemSchema.index({ title: 'text', description: 'text', tags: 'text' });
itemSchema.index({ type: 1, category: 1, status: 1, dateLostOrFound: -1 });
itemSchema.index({ 'location.geo': '2dsphere' }, { sparse: true });
module.exports = mongoose.models.Item || mongoose.model('Item', itemSchema);
