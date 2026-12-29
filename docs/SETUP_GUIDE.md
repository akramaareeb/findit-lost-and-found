# FindIt Setup Guide

## Prerequisites

- Node.js 20 or newer
- MongoDB locally or MongoDB Atlas
- Optional Cloudinary account for production image storage
- Optional SMTP account for verification and password-reset email

## Install

```bash
npm install
npm install --prefix client
npm install --prefix server
cp client/.env.example client/.env
cp server/.env.example server/.env
```

Edit `server/.env` with a real MongoDB URI and two different JWT secrets of at least 32 characters. Add Cloudinary and SMTP values for production uploads/email. Never commit `.env`.

## Run locally

```bash
npm run dev
```

Client: `http://localhost:5173`  
API: `http://localhost:5000/api/v1/health`

## Create the first admin

```bash
cd server
ADMIN_NAME="Admin Name" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="StrongPass123" npm run create-admin
```

## Seed local demo data

Use a strong password that you do not reuse elsewhere. The seed is idempotent and refuses to run in production unless `ALLOW_DEMO_SEED=true` is explicitly set.

```bash
DEMO_PASSWORD="<choose-a-strong-local-password>" npm run seed-demo
```

Demo logins are `demo.loser@findit.local` and `demo.finder@findit.local`.

## Verify

```bash
npm test
npm run lint
npm run build
```

## Production deployment

1. Build the client with `npm run build`.
2. Set `NODE_ENV=production`, `PORT`, `CLIENT_URLS`, `MONGODB_URI`, JWT secrets, Cloudinary and SMTP values on the server.
3. Start with `npm start --prefix server`.
4. When `client/dist` exists, Express serves the React app and API from the same origin.
5. Use HTTPS so Secure cookies work. If the frontend is deployed separately, set `VITE_API_BASE_URL`, `VITE_SOCKET_URL` and `CLIENT_URLS` to the exact frontend origin.
6. Schedule `npm run cleanup-expired --prefix server` if old active reports should expire after 180 days.
