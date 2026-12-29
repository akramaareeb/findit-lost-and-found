# FindIt Security and Architecture Audit

Audit date: 29 December 2026  
Scope: React client, Express API, Socket.io, MongoDB models, uploads, environment files, route authorization, ownership checks and automated tests.

This audit is evidence from code review and automated tests. It does **not** prove that the application is fully secure. Production security also depends on hosting, TLS, database access controls, secret management, dependency updates, monitoring, backups and operational response.

## Executive result

No production API key, database credential, JWT secret, Cloudinary secret or SMTP password was found in the project source or delivered ZIP. Only placeholders, public Vite URLs and clearly test-only values were present.

The audit found and fixed several privacy and abuse-resistance issues. Four security-focused tests were added. The full backend suite now passes with **17 tests across 4 suites**. Frontend lint and production build also pass, with one existing React Fast Refresh warning and no lint errors.

## Secret and environment review

### Checked

- Searched source, documentation, configuration and tests for API keys, passwords, tokens, MongoDB URIs, Cloudinary values and SMTP values.
- Confirmed there is no actual `.env` file in the workspace or delivered ZIP.
- Confirmed root, client and server `.gitignore` files exclude `.env` and `.env.*` while allowing `.env.example`.
- Confirmed `.env.example` files contain placeholders or local development examples only.
- Confirmed Vite exposes only:
  - `VITE_API_BASE_URL`
  - `VITE_SOCKET_URL`
- Confirmed JWT, MongoDB, Cloudinary and SMTP values are read only by server code.
- Confirmed access and refresh tokens are HttpOnly cookies and are not returned in JSON or stored in browser local storage.
- Confirmed password, refresh-token hashes, reset/verification token hashes, failed-login counters and lockout fields are excluded from normal user JSON.

### Notes

- `server/tests/setupEnv.js` contains test-only JWT values. They must never be reused outside tests.
- Test accounts use example passwords in automated tests only.
- The local MongoDB URI in `server/.env.example` is a development example without credentials. Production must use a protected MongoDB deployment and a secret connection string.

## Authentication and authorization review

### Controls verified

- Registration uses strict Zod validation and rejects a client-supplied `role`.
- New accounts are always created with the database role `user`.
- Passwords are hashed with bcrypt at cost 12.
- Login returns a generic invalid-credentials message and uses a dummy bcrypt comparison for unknown email addresses.
- Five failed login attempts trigger a temporary account lock.
- Access and refresh JWTs use separate secrets and token-type claims.
- JWT signing and verification are now explicitly restricted to `HS256`.
- JWT secrets must be at least 32 characters when configured, and access/refresh secrets must differ.
- Refresh tokens are hashed in MongoDB, rotated on use and reuse revokes stored sessions.
- Password reset and email verification tokens are random, hashed, expiring and single-use.
- Password changes invalidate older access tokens.
- Authentication reloads the user and role from MongoDB instead of trusting a role supplied by the frontend.
- Suspended users are rejected by HTTP authentication.
- Socket.io authentication now also rejects access tokens issued before a password change.
- Cookie-authenticated mutating requests require a matching CSRF header and cookie using timing-safe comparison.
- Auth and password-reset endpoints have dedicated rate limits.
- A general write rate limit was added for mutating API requests.

### Route access summary

Public:

- Health check
- Category list
- Public active item list and item details
- Register, login, refresh, forgot/reset password and email verification

Authenticated user:

- Own profile and password
- Create/update/delete/status for owned items, subject to moderator/admin override
- Matches for owned items, subject to moderator/admin override
- Own claims and claims received on owned items
- Own conversations and messages
- Own notifications
- Submit reports

Admin or moderator:

- Dashboard and category list
- Item, claim and report moderation lists
- Item removal and report-status review

Admin only:

- User list, suspension/activation and role changes
- Category creation/deactivation

## Ownership and private-data review

### Controls verified

- Item update, delete, status and matches require the item owner, moderator or admin.
- Removed items are hidden from public item details.
- Claim creation derives claimant and owner on the server; clients cannot supply either identity.
- Claim lists are scoped to claimant or owner.
- Only the claimant can cancel a claim.
- Only the item reporter, moderator or admin can approve or reject a claim.
- Conversation lists are scoped to participants.
- Message history and sending require conversation membership.
- Socket room joining, sending and typing require conversation membership.
- Notification listing, marking one read and marking all read are scoped to the recipient.
- Public item responses populate only reporter name and profile image, not email or phone.
- Claim responses populate only limited claimant fields.
- Admin user/claim/report responses intentionally include email addresses for moderation and are role-restricted.

### Fixes made

1. **Exact coordinates removed from public item data**  
   Public item list/detail, match candidates and claim item summaries no longer expose stored GeoJSON coordinates. Matching still uses coordinates internally.

2. **Report target validation added**  
   Reports now verify that the target user, item, claim or message exists. Users cannot report their own account. Claim and message reports require the reporter to be involved, unless they are an admin or moderator.

3. **Related-item conversation party check added**  
   A conversation linked to an item must include that item's reporter. This prevents attaching unrelated private conversations to another user's item.

4. **Presence broadcast reduced**  
   Socket presence is no longer broadcast to every authenticated user.

## Input, upload and injection review

### Controls verified

- Zod schemas are strict for authentication, profile, items, claims, conversations, messages, reports and admin actions.
- Object IDs are format-validated before database use.
- Request bodies are limited to 1 MB for JSON and URL-encoded data.
- MongoDB operator-style keys beginning with `$` or containing `.` are removed from body, query and params.
- Public city filtering escapes regular-expression characters.
- Uploads use Multer memory storage with:
  - Maximum 5 files for item images
  - Maximum 5 MB per file
  - JPEG, PNG, GIF and WebP MIME allowlist
  - Magic-byte/content-signature validation
  - MIME/content mismatch rejection
  - Random UUID storage names
  - No client-controlled storage path
  - Cleanup after failed item creation/update
- SVG and executable uploads are not accepted.
- Local uploaded files are served only from the item-upload directory and use generated filenames.

### Fixes made

5. **Admin search regular expressions escaped**  
   Admin user/item search now treats search text literally. Invalid or expensive regex patterns supplied by an admin/moderator no longer reach MongoDB as regex syntax.

6. **Production error details reduced**  
   Mongoose and validation detail objects are no longer returned in production responses. Production 500 responses use a generic message and do not expose stack traces.

7. **CORS rejection status corrected**  
   Disallowed origins now produce HTTP 403 instead of an internal-server-error style response.

## CORS, headers and transport review

- Helmet is enabled.
- `x-powered-by` is disabled.
- CORS uses an explicit origin allowlist with credentials.
- `CLIENT_URLS` values are now validated as exact HTTP(S) origins without paths.
- Socket.io CORS uses the same configured client origins.
- Production cookies are Secure and HttpOnly for access/refresh tokens.
- Cookies use `SameSite=Lax`.
- Refresh-token cookie path is restricted to `/api/v1/auth`.
- Production startup now requires MongoDB, both JWT secrets, Cloudinary and SMTP configuration. This prevents silently falling back to local public uploads or non-delivered password-reset email in production.

## Architecture and code organization review

- Client and server are separate applications in a monorepo.
- Backend responsibilities are separated into routes, controllers, services, models, middleware, validators, sockets, jobs and utilities.
- Frontend responsibilities are separated into pages, layout/common/item components, context, services, routes, constants and styles.
- Secrets and privileged operations remain server-side.
- Admin authorization is enforced by backend middleware, not only by hiding frontend links.
- Storage is isolated behind a storage service.
- Matching is isolated behind a matching service.
- Authentication/session logic is isolated behind an auth service and token utility.

## Automated evidence

Commands run after fixes:

```bash
npm test
npm run lint
npm run build
```

Results:

- Backend: **4 test suites passed, 17 tests passed**
- Lint: passed with **0 errors** and 1 React Fast Refresh warning
- Frontend production build: passed
- Actual `.env` files found in workspace: **none**
- ZIP environment entries: only `client/.env.example` and `server/.env.example`

New security tests cover:

- Exact coordinates hidden from public item list/detail
- Outsider cannot approve another user's claim
- Outsider cannot mark another user's notification read
- Nonexistent report target rejected
- Unrelated related-item conversation rejected
- Admin search treats `[` literally instead of failing as regex syntax

Existing tests also cover role injection rejection, password hashing, duplicate email, invalid login, protected routes, CSRF, refresh rotation/reuse, admin authorization, password reset reuse, item ownership, fake image upload, claim flow, conversation privacy and suspended-user blocking.

`npm audit` could not be completed in this environment because the package registry policy denied the audit endpoint. Dependency vulnerability status therefore remains unverified by that tool and should be checked in CI or a normal npm environment before deployment.

## Remaining risks and recommended next controls

1. **Email verification is not required before login.**  
   Decide whether unverified accounts should be limited until verification, especially before public launch.

2. **Claim proof is not field-level encrypted.**  
   It is access-controlled and not public, but database compromise would expose it. Consider encryption at rest with managed keys, stricter retention and deletion rules.

3. **Messages are not end-to-end encrypted.**  
   They are private between participants at the application layer, but server/database operators can access stored messages.

4. **Image decoding limits are incomplete.**  
   Magic-byte validation stops obvious fake files, but image dimensions, decompression bombs and malicious metadata are not fully inspected. Add a hardened image decoder/re-encoder and dimension/pixel limits before accepting untrusted public uploads at scale.

5. **Spam and abuse controls are basic.**  
   Rate limits exist, but there is no CAPTCHA, email-domain policy, content moderation queue automation, block-user feature or per-user daily claim/message quota.

6. **Any authenticated user can start a general conversation with another active user.**  
   Related-item conversations are restricted, but general messaging could still be used for spam. Consider requiring a shared item/claim context or adding block/report controls.

7. **Suspended users with already-open sockets are not forcibly disconnected.**  
   New HTTP and socket authentication are blocked, but an existing socket may remain connected until disconnect or token expiry. Add session/socket revocation on suspension and password change.

8. **No audit log for admin actions.**  
   Role changes, suspensions, item removals and report reviews should be recorded with actor, target, timestamp and reason.

9. **No automated dependency, SAST, secret-scanning or penetration-test gate.**  
   Add CI checks such as dependency audit, secret scanning, CodeQL/Semgrep and container/host scanning. Run an independent penetration test before handling sensitive production data.

10. **Production operations are outside the codebase.**  
    TLS, MongoDB network restrictions, least-privilege database users, backups, restore tests, log retention, alerting, WAF/reverse-proxy limits and incident response must be configured by the deployment owner.

11. **Cross-site cookie deployment needs care.**  
    `SameSite=Lax` is suitable for same-site deployment. A separately hosted frontend on another site may require a deliberate cookie/CORS/CSRF design rather than weakening controls casually.

12. **Frontend bundle is large.**  
    This is primarily performance risk, not a direct security flaw. Route-level code splitting should be added before public launch.

## Deployment checklist

- Use unique production JWT secrets of at least 32 characters.
- Store all secrets in the hosting provider's secret manager, never in Git or Vite variables.
- Use HTTPS everywhere.
- Restrict MongoDB network access and use a least-privilege database user.
- Configure Cloudinary and SMTP before production startup.
- Set `CLIENT_URLS` to exact production frontend origins only.
- Create the first admin with the provided script, then remove admin bootstrap credentials from the shell environment.
- Enable dependency and secret scanning in CI.
- Configure backups, monitoring, alerts and log review.
- Test password reset, email verification, uploads, chat and admin access in the deployed environment.
