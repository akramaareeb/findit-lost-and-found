# FindIt Architecture

## System overview

FindIt is a monorepo with a React/Vite client and an Express API. MongoDB stores users, items, claims, conversations, messages, notifications and reports. Socket.io provides authenticated real-time chat and notifications. Cloudinary stores validated item images. The browser never receives database credentials, JWT secrets, Cloudinary secrets or SMTP credentials.

## Request flow

1. React sends requests to `/api/v1` through the Vite proxy in development.
2. Express applies Helmet, explicit-origin CORS, body-size limits and cookie parsing.
3. Route validators reject malformed input before controllers run.
4. Authentication middleware verifies the access token and loads the current user from MongoDB.
5. Authorization and ownership checks run on the server for every protected resource.
6. Services contain matching, notification, email, upload and other reusable business logic.
7. Controllers return a consistent JSON envelope and pass unexpected errors to centralized handling.

## Security boundaries

- `client/` contains only public `VITE_` configuration.
- `server/.env` contains secrets and is ignored by Git.
- Roles are read from the database, never trusted from request bodies.
- Private claim proof is returned only to the claimant and item reporter.
- Uploads are type-, content- and size-validated before Cloudinary storage.
- Socket rooms are joined only after token and conversation-membership checks.

## Folder responsibilities

### Client

- `components/common`: buttons, inputs, modals, loaders and empty/error states.
- `components/layout`: navbar, footer, sidebar and page shells.
- `components/forms`: reusable validated form sections.
- `components/items`: item cards, filters, galleries and match displays.
- `pages`: route-level screens grouped by feature.
- `context`: authentication and other global state providers.
- `hooks`: reusable React hooks.
- `services`: Axios and Socket.io communication.
- `routes`: route definitions and protected-route wrappers.
- `utils`, `constants`, `styles`: formatting/helpers, shared values and global CSS.

### Server

- `config`: environment, database and Cloudinary configuration.
- `controllers`: HTTP request/response coordination.
- `models`: Mongoose schemas, indexes and model methods.
- `routes`: versioned REST route registration.
- `middleware`: authentication, authorization, validation, uploads, rate limits and errors.
- `services`: matching, tokens, email, notifications and storage logic.
- `validators`: Zod request schemas.
- `sockets`: authenticated Socket.io setup and event handlers.
- `jobs`: scheduled cleanup and maintenance tasks.
- `tests`: Jest and Supertest suites.

## Delivery phases

All six phases are implemented: architecture, database/authentication, items/uploads/matching, claims/notifications/chat, complete frontend/admin tools, and tests/documentation/deployment readiness.
