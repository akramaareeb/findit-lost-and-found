# FindIt – Advanced Lost & Found Management Platform

FindIt helps people report lost and found belongings, discover possible matches, verify claims privately, chat in real time and recover items safely.

## Features

- Secure registration, login, logout, refresh-token rotation, email verification and password reset
- User, moderator and admin role-based access control
- Lost/found item CRUD with ownership checks
- Secure image validation and Cloudinary storage, with local development fallback
- Search, category/type/city filters, sorting and pagination
- Smart matching with 0–100 score and matching reasons
- Private claim proof, approval/rejection/cancellation and notifications
- Authenticated Socket.io chat, typing indicators, presence and read receipts
- User dashboard, reports, claims, messages, notifications and profile settings
- Admin dashboard, user/item/claim/report management, category management and analytics
- CSRF protection, rate limiting, Helmet, explicit CORS, NoSQL sanitization and centralized errors
- Jest/Supertest backend tests with in-memory MongoDB

## Technology stack

- Frontend: React, Vite, React Router, Tailwind CSS, Axios, React Hook Form, Zod, Context API, Lucide React, Socket.io-client
- Backend: Node.js, Express, MongoDB, Mongoose, JWT, bcrypt, Socket.io, Multer, Cloudinary, Zod, Nodemailer
- Quality: ESLint, Prettier, Jest, Supertest

## Folder structure

```text
FindIt/
├── client/   React application
├── server/   Express API, Socket.io, jobs and tests
├── docs/     Architecture, API, database and setup documentation
├── package.json
└── README.md
```

## Quick start

```bash
npm install
npm install --prefix client
npm install --prefix server
cp client/.env.example client/.env
cp server/.env.example server/.env
npm run dev
```

Before starting, set `MONGODB_URI`, `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in `server/.env`.

Open `http://localhost:5173`. API health: `http://localhost:5000/api/v1/health`.

## Environment variables

`VITE_` variables are public browser configuration and must never contain secrets. Database, JWT, Cloudinary and SMTP values belong only in `server/.env`, which is ignored by Git.

## Commands

```bash
npm run dev                         # client and server together
npm test                            # backend tests
npm run lint                        # client and server lint
npm run build                       # production frontend build
npm start --prefix server           # production API + built client
npm run create-admin --prefix server
DEMO_PASSWORD="<choose-a-strong-local-password>" npm run seed-demo --prefix server
npm run cleanup-expired --prefix server
```

## Documentation

- `docs/ARCHITECTURE.md`
- `docs/API_DOCUMENTATION.md`
- `docs/DATABASE_SCHEMA.md`
- `docs/SETUP_GUIDE.md`
- `SECURITY_AUDIT.md`

## Screenshots

Run the app locally and add screenshots of the landing page, item details, dashboard, messages and admin analytics here before publishing the portfolio repository.

## Deployment

See `docs/DEPLOYMENT.md` for the free GitHub + Render + MongoDB Atlas + Cloudinary + SMTP checklist. Production requires HTTPS, MongoDB, strong JWT secrets, Cloudinary for durable image storage and SMTP for email delivery.
