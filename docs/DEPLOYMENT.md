# FindIt free deployment checklist

Goal: one public HTTPS link that anyone can open and use.

## Services

1. GitHub repository for the source code.
2. Render free web service for the React build, Express API and Socket.io.
3. MongoDB Atlas free cluster for production data.
4. Cloudinary free account for durable item/profile images.
5. SMTP provider for verification and password-reset email.

## Before deploying

- Confirm `.env` files are not committed. Only `.env.example` files belong in Git.
- Run backend tests, lint and the frontend production build.
- Use separate production secrets. Never reuse local JWT, database, Cloudinary or SMTP secrets in chat, screenshots or Git.

## Render

- Create a Blueprint or Web Service from the GitHub repository.
- `render.yaml` contains the build/start commands and environment variable names.
- Set `CLIENT_URLS` to the exact Render origin, for example `https://findit.onrender.com` with no trailing path.
- Fill MongoDB, Cloudinary and SMTP values only in Render environment settings.
- Render generates separate JWT access and refresh secrets from `render.yaml`.
- After deploy, verify `/api/v1/health`, registration/login, item creation with an image, claim, chat and notifications.

## MongoDB Atlas

- Create a free cluster and a least-privilege database user for FindIt.
- Allow Render to connect. A broad network allowlist is convenient for a demo but increases exposure; use the narrowest option available on the chosen plan.
- Put the connection string only in Render as `MONGODB_URI`.

## Cloudinary and SMTP

- Put Cloudinary values only in Render environment settings.
- Configure a verified sender/domain with the SMTP provider where required.
- Set `EMAIL_FROM` to that verified sender.

## Admin and demo data

- Create the production admin with a strong unique password entered only in a secure terminal/environment prompt.
- Do not publish admin credentials.
- Demo seed is blocked in production unless `ALLOW_DEMO_SEED=true`; only enable it intentionally, then remove that variable after seeding.

## Free-tier note

A free Render service can sleep after inactivity, so the first request may be slow. This is acceptable for a portfolio demo, not a high-availability production service.
