const mongoose = require('mongoose');
const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, minlength: 2, maxlength: 60 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);
module.exports = mongoose.models.Category || mongoose.model('Category', categorySchema);
