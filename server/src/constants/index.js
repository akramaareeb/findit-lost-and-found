const ROLES = Object.freeze({ USER: 'user', MODERATOR: 'moderator', ADMIN: 'admin' });
const ITEM_TYPES = Object.freeze(['lost', 'found']);
const ITEM_CATEGORIES = Object.freeze([
  'Mobile Phones',
  'Laptops',
  'Wallets',
  'Bags',
  'Documents',
  'Keys',
  'Watches',
  'Jewellery',
  'Electronics',
  'Other',
]);
const ITEM_STATUSES = Object.freeze(['active', 'recovered', 'returned', 'removed', 'expired']);
const CLAIM_STATUSES = Object.freeze(['pending', 'approved', 'rejected', 'cancelled']);
const REPORT_STATUSES = Object.freeze(['open', 'reviewing', 'resolved', 'dismissed']);
module.exports = {
  ROLES,
  ITEM_TYPES,
  ITEM_CATEGORIES,
  ITEM_STATUSES,
  CLAIM_STATUSES,
  REPORT_STATUSES,
};
