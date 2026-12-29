# FindIt Database Schema

Phase 2 implements Mongoose models for `users`, `items`, `claims`, `conversations`, `messages`, `notifications` and `reports`.

## Users

Name, unique lowercase email, bcrypt password hash (`select: false`), optional phone/profile image, role (`user`, `moderator`, `admin`), active and email-verified flags, hashed refresh sessions, password/email token hashes with expiry, failed-login lockout fields and timestamps. Sensitive fields are excluded from JSON.

## Items

Title, description, category, lost/found type, up to five Cloudinary images, structured location with optional GeoJSON point, date, status, creator and tags. Text, compound and sparse 2dsphere indexes support search/filtering.

## Claims

Item, claimant, owner, description, private proof details and status. A partial unique index prevents duplicate pending claims by the same claimant for the same item.

## Conversations and messages

Conversations store exactly two participants, a unique participant key, optional related item and last-message metadata. Messages store conversation, sender, receiver, text, read timestamp and timestamps with conversation/read indexes.

## Notifications and reports

Notifications store recipient, type, title, message, related resource and read state. Reports store reporter, target type/id, reason, description, moderation status and reviewer.
