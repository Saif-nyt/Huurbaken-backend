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
  lib/storage/  private upload storage (local + cloudinary drivers)
  middleware/   auth, validation, upload, rate limiting, error handling
  models/       Mongoose models (Enquiry, ContactMessage)
  routes/       public and admin routers
  validators/   Zod schemas
  app.js        Express app wiring
  server.js     entrypoint (connect DB, then start)
scripts/
  seed-admin.js create/promote the first administrator
storage/
  private/      local-driver uploads (git-ignored, dev only)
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
| `STORAGE_DRIVER`     | `local` (default dev) or `cloudinary` (production)  |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name (required for `cloudinary`) |
| `CLOUDINARY_API_KEY` | Cloudinary API key (required for `cloudinary`)      |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret (required for `cloudinary`) |

### Image storage

Enquiry images are stored privately; MongoDB only ever holds their metadata and
a server-side storage key, never the bytes.

- `STORAGE_DRIVER=local` (development default) writes uploads to
  `storage/private/` and serves them only through authenticated API routes.
  Starting the server with `NODE_ENV=production` and `STORAGE_DRIVER=local`
  **aborts startup** — production must use a remote driver.
- `STORAGE_DRIVER=cloudinary` uploads each image as a Cloudinary **private**
  resource (`type: "private"`). Reads are proxied through the authenticated
  admin image endpoint from a short-lived (~60s) signed URL. Requires `CLOUDINARY_CLOUD_NAME`,
  `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`; the server refuses to start
  without them.

### Vercel project settings

Configure these values in the **backend** Vercel project:

- `MONGODB_URI`, `MONGODB_DB`
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- `FRONTEND_URL` set to the deployed frontend origin
- `STORAGE_DRIVER=cloudinary`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

In the separate **frontend** Vercel project, set `NEXT_PUBLIC_API_URL` to the
backend origin and `NEXT_PUBLIC_SITE_URL` to the frontend origin. The public API
URL is embedded when the frontend is built, so deploy again after changing it.
Never put Cloudinary or database credentials in the frontend project.

Local-storage image references are not portable: they point to files in the
local backend's `storage/private/` directory. They must be uploaded to the
configured cloud provider and their MongoDB references updated before those
images can be served by production. Do not copy local enquiry records into a
production database as part of image migration.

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
| `POST` | `/api/contact`   | General contact message (rate limited)         |
| `*`    | `/api/auth/*`    | Better Auth (sign-in, session, sign-out)       |

`POST /api/inquiries` accepts the property/owner fields collected by the
frontend form. `honeypot` must be empty; otherwise the request is accepted but
discarded. The response returns only the public `reference`:

```json
{ "data": { "reference": "HB-2612-D1A1755E" } }
```

It accepts either `application/json` (no images) or `multipart/form-data` with
up to **5** files under the field name **`images`**. Each file must be a real
JPEG, PNG or WebP (verified from magic bytes, not the filename or declared
mimetype), at most **4 MB**, with a **4 MB total image limit** to stay below
Vercel's request-body ceiling. The text fields are validated exactly as in the
JSON flow (with `privacyAccepted` sent as `"true"` or `"on"`). Invalid fields or
files are rejected with `422`/`413` before anything is stored. If the honeypot
is filled the request still returns `201` with a reference, but no enquiry and
no files are kept.

### Admin (require an authenticated `admin` session)

| Method   | Path                               | Notes                          |
| -------- | ---------------------------------- | ------------------------------ |
| `GET`    | `/api/admin/stats`                 | Dashboard totals + recent      |
| `GET`    | `/api/admin/inquiries`             | Paginated list (`page`, `limit`, `status`, `propertyType`, `q`, `sort`) |
| `GET`    | `/api/admin/inquiries/:id`         | Single enquiry                 |
| `GET`    | `/api/admin/inquiries/:id/images/:imageId` | Stream/redirect one private image (admin session required) |
| `PATCH`  | `/api/admin/inquiries/:id`         | Update permitted fields + note |
| `PATCH`  | `/api/admin/inquiries/:id/status`  | Update status (+ optional note) |
| `DELETE` | `/api/admin/inquiries/:id`         | Archive (default) or `?hard=true` |

## Data model

`Enquiry` stores the property details, seller contact data, submission language,
first-contact status (default `new`), an array of internal notes, an array of
`images` (provider, storage key, format, size, original name, optional
width/height), and `createdAt`/`updatedAt` timestamps. The storage key is never
returned by the API; admins read bytes through the authenticated image
endpoint. Statuses: `new`, `under_review`, `contacted`,
`viewing_scheduled`, `offer_prepared`, `negotiation`, `purchased`, `rejected`,
`archived`. Indexes are created on startup for reference, status, city, email,
name and date fields. Better Auth manages the `user`, `session`, `account` and
`verification` collections.

## Security

- Every admin route verifies the session and the `admin` role server-side.
- Zod validation + explicit field whitelisting prevent mass assignment.
- Helmet, CORS (single trusted origin, credentials), JSON body size limit.
- Uploads are content-sniffed (`file-type`) and restricted to JPEG/PNG/WebP,
  ≤4 MB/file, ≤4 MB total, ≤5 files; filenames and declared mimetypes are ignored.
- Stored images are private: they are only readable through the admin-only
  delivery endpoint (local stream with `Cache-Control: private, no-store`, or a
  short-lived signed Cloudinary URL). Storage keys never leave the server.
- Hard-deleting an enquiry also removes its stored files.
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
