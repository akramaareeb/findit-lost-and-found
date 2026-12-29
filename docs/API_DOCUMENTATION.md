# FindIt API Documentation

Base URL: `/api/v1`

## Public and authentication

- `GET /health`
- `GET /categories`
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/forgot-password`
- `POST /auth/reset-password/:token`
- `GET /auth/verify-email/:token`
- `GET /auth/me`

## Users

- `GET /users/profile`
- `PATCH /users/profile`
- `PATCH /users/profile-image` (`multipart/form-data`, field `profileImage`)
- `PATCH /users/change-password`

## Items and matching

- `POST /items` (authenticated, multipart field `images`, maximum 5)
- `GET /items?search=&category=&type=&city=&status=&sort=&page=&limit=`
- `GET /items/:id`
- `GET /items/my-reports`
- `PATCH /items/:id`
- `DELETE /items/:id`
- `PATCH /items/:id/status`
- `GET /matches/:itemId` (owner, moderator or admin)

## Claims

- `POST /claims`
- `GET /claims/my-claims`
- `GET /claims/received`
- `PATCH /claims/:id/status` with `approved`, `rejected` or `cancelled`

## Conversations and notifications

- `GET /conversations`
- `POST /conversations`
- `GET /conversations/:id/messages`
- `POST /conversations/:id/messages`
- `GET /notifications`
- `PATCH /notifications/:id/read`
- `PATCH /notifications/read-all`
- `POST /reports`

Socket.io events: `conversation:join`, `message:send`, `message:new`, `typing`, `presence:update`, `notification:new`.

## Admin and moderation

- `GET /admin/dashboard`
- `GET /admin/users` (admin)
- `PATCH /admin/users/:id/status` (admin)
- `PATCH /admin/users/:id/role` (admin)
- `GET /admin/items`
- `DELETE /admin/items/:id`
- `GET /admin/claims`
- `GET /admin/reports`
- `PATCH /admin/reports/:id/status`
- `GET /admin/categories`
- `POST /admin/categories` (admin)
- `DELETE /admin/categories/:name` (admin)

Cookie-authenticated mutating requests require the `csrf_token` cookie value in the `x-csrf-token` header. Access and refresh tokens are HttpOnly cookies and are never returned in JSON.
