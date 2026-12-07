# Huurbaken — Backend API

Express + MongoDB API for the Huurbaken property acquisition website. It stores
property enquiries, exposes protected administrator endpoints, and hosts
[Better Auth](https://www.better-auth.com) for administrator sessions.

## Stack

- Node.js (ESM, `"type": "module"`)
- Express 5
- MongoDB (Mongoose for the enquiry models, native driver for Better Auth)
- Better Auth (email + password, admin role)
- Zod validation, Helmet, CORS, express-rate-limit

## Folder structure

```
src/
  config/       env loading + database connection
  controllers/  request handlers
  lib/          auth instance, http helpers, constants, reference generator
  middleware/   auth, validation, rate limiting, error handling
  models/       Mongoose models (Enquiry, ContactMessage)
  routes/       public and admin routers
  validators/   Zod schemas
  app.js        Express app wiring
  server.js     entrypoint (connect DB, then start)
scripts/
  seed-admin.js create/promote the first administrator
```

## Setup

```bash
npm install
cp .env.example .env   # then fill in the values
npm run dev            # http://localhost:4000
```

### Environment variables

| Variable             | Purpose                                             |
| -------------------- | --------------------------------------------------- |
| `NODE_ENV`           | `development` or `production`                       |
| `PORT`               | API port (default `4000`)                           |
| `MONGODB_URI`        | MongoDB connection string                           |
| `MONGODB_DB`         | Database name (default `huurbaken`)                 |
| `BETTER_AUTH_SECRET` | ≥ 32 char random secret (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL`    | Public origin of this API                           |
| `FRONTEND_URL`       | Public origin of the Next.js app (CORS + trusted)   |
| `ADMIN_EMAIL`        | Used only by `npm run seed:admin`                   |
| `ADMIN_PASSWORD`     | Used only by `npm run seed:admin` (min 10 chars)    |
| `ADMIN_NAME`         | Display name for the seeded administrator           |

### Vercel project settings

Configure these values in the **backend** Vercel project:

- `MONGODB_URI`, `MONGODB_DB`
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- `FRONTEND_URL` set to the deployed frontend origin

In the separate **frontend** Vercel project, set `NEXT_PUBLIC_API_URL` to the
backend origin and `NEXT_PUBLIC_SITE_URL` to the frontend origin. The public API
URL is embedded when the frontend is built, so deploy again after changing it.
Public enquiry browser requests use same-origin Next.js route handlers, which
relay the request to this API and keep the access cookie on the frontend host.
This avoids reliance on third-party cookies between separately deployed
frontend and API origins. No additional environment variables are required.

## Create the first administrator

There is no public registration. Provision the administrator from the server:

```bash
# ADMIN_EMAIL / ADMIN_PASSWORD read from .env
npm run seed:admin
```

The script signs the user up with Better Auth and sets `role = "admin"`. It is
idempotent: running it again promotes the existing account.

To change the administrator password, set a new `ADMIN_PASSWORD` and run:

```bash
ADMIN_RESET=1 npm run seed:admin
```

This deletes the existing user and related sessions/accounts, then recreates it
with the new password.

## API

All responses use `{ "data": ... }` on success and
`{ "error": { "code", "message", "details?" } }` on failure. Authentication uses
Better Auth session cookies.

### Public

| Method | Path             | Notes                                          |
| ------ | ---------------- | ---------------------------------------------- |
| `GET`  | `/`              | API index (name, version, endpoint list)       |
| `GET`  | `/api/health`    | Service + database status                      |
| `POST` | `/api/inquiries` | Create a property enquiry (rate limited, honeypot) |
| `GET`  | `/api/inquiries/current` | Retrieve the enquiry associated with the browser's access cookie |
| `DELETE` | `/api/inquiries/current` | Revoke browser access to the current enquiry |
| `POST` | `/api/contact`   | General contact message (rate limited)         |
| `*`    | `/api/auth/*`    | Better Auth (sign-in, session, sign-out)       |

`POST /api/inquiries` accepts the property/owner fields collected by the
frontend form. `honeypot` must be empty; otherwise the request is accepted but
discarded. The response returns only the public `reference`:

```json
{ "data": { "reference": "HB-2612-D1A1755E" } }
```

It accepts a JSON request containing the property and owner fields collected by
the frontend form. File and multipart uploads are not supported. If the
honeypot is filled the request still returns `201` with a reference, but no
enquiry is stored.

### Admin (require an authenticated `admin` session)

| Method   | Path                               | Notes                          |
| -------- | ---------------------------------- | ------------------------------ |
| `GET`    | `/api/admin/stats`                 | Dashboard totals + recent      |
| `GET`    | `/api/admin/inquiries`             | Paginated list (`page`, `limit`, `status`, `propertyType`, `q`, `sort`) |
| `GET`    | `/api/admin/inquiries/:id`         | Single enquiry                 |
| `PATCH`  | `/api/admin/inquiries/:id`         | Update permitted fields + note |
| `PATCH`  | `/api/admin/inquiries/:id/status`  | Update status (+ optional note) |
| `DELETE` | `/api/admin/inquiries/:id`         | Archive (default) or `?hard=true` |

## Data model

`Enquiry` stores the property details, seller contact data, submission language,
first-contact status (default `new`), an array of internal notes, and
`createdAt`/`updatedAt` timestamps. Existing records may retain legacy image
metadata; new submissions do not store images, and admin APIs omit that legacy
field. Statuses: `new`, `under_review`, `contacted`,
`viewing_scheduled`, `offer_prepared`, `negotiation`, `purchased`, `rejected`,
`archived`. Indexes are created on startup for reference, status, city, email,
name and date fields. Better Auth manages the `user`, `session`, `account` and
`verification` collections.

## Security

- Every admin route verifies the session and the `admin` role server-side.
- Zod validation + explicit field whitelisting prevent mass assignment.
- Helmet, CORS (single trusted origin, credentials), JSON body size limit.
- The public enquiry endpoint accepts JSON only; there are no file-upload or
  image-delivery endpoints.
- A random 256-bit enquiry access token is stored only as a SHA-256 hash in the
  enquiry record. The frontend proxy stores the token in an `HttpOnly`,
  `Secure` production cookie for 180 days and forwards it only to the API.
  Retrieval returns only confirmation fields, never contact details, internal
  notes or status history. Clearing the confirmation revokes the token. No
  public lookup by reference is provided.
- Rate limiting on enquiry, contact and credential endpoints.
- A honeypot field silently discards automated submissions.
- Errors never return stack traces or internal identifiers.

## Deployment

- Set `NODE_ENV=production`, a production `BETTER_AUTH_URL` (HTTPS) and the real
  `FRONTEND_URL`.
- In production the auth cookies use `SameSite=None; Secure` for the
  cross-site frontend. Both apps must be served over HTTPS.
- Set `trust proxy` (done automatically in production) when behind a proxy such
  as Render/Fly/Railway so client IPs are correct for rate limiting.
- Point `MONGODB_URI` at MongoDB Atlas and allowlist the host.
