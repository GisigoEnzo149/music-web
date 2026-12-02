# A$AP Sky — beats, sound kits and studio services

A beat marketplace, digital sound-kit store and studio-services site for an
independent producer in Kigali. The original React front end runs against a
local API server, so the whole site works on one port with no hosted services.

- **Front end:** React 19, Vite, Tailwind CSS 4, framer-motion, lucide-react —
  the site's own pages and components, unchanged, in `client/`
- **API:** Express 5 + TypeScript, one handler per original endpoint, in
  `server/`
- **Database:** PostgreSQL. With no `DATABASE_URL` set, the app uses an
  embedded PostgreSQL engine (PGlite) that keeps the database in `data/pglite`,
  so nothing has to be installed. Point `DATABASE_URL` at a normal PostgreSQL
  server and the same SQL and migrations run there instead.
- **Storage:** uploaded and seeded files live in `uploads/` (public) and
  `uploads/private`, with short-lived signed links for anything private.

The front end talks only to `/api/...` — the same routes, request shapes and
response shapes it was written for. It never references Supabase or environment
variables, so the hosted backend it originally used is not part of this
repository (neither is the old `api/` folder of Vercel functions).

## Run it locally

Requirements: Node.js 20.19+ or 22.12+ and npm. No database server is needed.

```bash
npm install
npm run db:seed      # migrations + demo catalogue (skip with -- --no-demo)
npm run admin:reset  # create the first administrator (prompts for a password)
npm run dev          # http://localhost:3000
```

Then open <http://localhost:3000>. Sign in at <http://localhost:3000/admin/login>.

There is no password built into the code. The first account is the one you
create with `npm run admin:reset` (or non-interactively with
`ADMIN_USERNAME=... ADMIN_PASSWORD=... npm run db:seed`). The password must be
at least 10 characters and is stored only as a scrypt hash. To change or
recover it later, stop the app and run `npm run admin:reset` again.

`npm run db:seed` fills a fresh database with six beats, two sound kits, four
engineering services, the page content and the store settings, so the site
looks finished on first run. The audio and artwork it references ship in
`client/public/media`. Everything is ordinary rows: edit or remove it from the
administration screens. Run it with `-- --no-demo` to start empty.

Stop the app before running `db:seed` or `admin:reset`: the embedded database
allows only one process at a time.

### Using a real PostgreSQL server

```bash
docker compose up -d
```

Then copy `.env.example` to `.env` and set:

```env
DATABASE_URL=postgresql://asapsky:local_dev_only@localhost:5432/asapsky
```

The app applies pending migrations on every start.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API and React app with hot reload on port 3000 |
| `npm run build` | Type-checks and builds the client (`client/dist/`) and server (`dist-server/`) |
| `npm start` | Runs the production build (`npm run build` first) |
| `npm run db:migrate` | Applies pending SQL migrations |
| `npm run db:seed` | Migrations, demo content, optional admin from the environment |
| `npm run admin:reset` | Creates the first admin or resets a password from the terminal |
| `npm test` | API tests (supertest against an in-memory database) |
| `npm run typecheck` | TypeScript across client, server and tests |
| `npm run lint` | ESLint |

## How it is organised

```
client/                 The original front end, exactly as shipped
  index.html            Page shell (fonts, theme bootstrap)
  public/               Static files, including media/artwork, media/previews,
                        media/studio used by the seeded catalogue
  src/
    components/         public/, admin/, audio/, visuals/ UI
    contexts/           Admin auth, audio player, cart, store data, theme, toast
    lib/                audioWaveform.js (uploads), formatters.js
    pages/              Storefront pages and pages/admin/*
server/                 Everything that runs on the machine
  index.ts              Entry point: migrations, then the HTTP server
  app.ts                Express app, security headers, route wiring
  api/                  One handler per original endpoint:
                          public-catalog, admin-auth, bookings, checkout,
                          download, admin-manage, admin-upload,
                          payments-webhook, helpers, validation, context
  routes/storage.ts     Signed upload (PUT) and private download (GET) streaming
  db/
    migrations/         Numbered SQL files applied in order
    types.ts            One TypeScript type per table
    demo-catalog.ts     The seeded catalogue and page content
    seed.ts             Migrations plus demo content
    reset-admin.ts      First admin / password reset from the terminal
  lib/                  Database access, query builder, config, password
                        hashing, storage, signed links, paths
  tests/                API tests (supertest)
uploads/public/         Files served to visitors under /uploads/...
uploads/private/        Masters and kit archives, released only through
                        signed links after a verified payment
data/pglite/            Embedded database (created at runtime, git-ignored)
```

Both halves are installed and run together from the one `package.json` at the
project root: `npm install` once, then `npm run dev` starts the API and serves
the React app from the same port.

## The database

Everything is in `server/db/migrations/0001_init.sql`.

| Table | Purpose |
| --- | --- |
| `admin_users`, `admin_sessions` | Administrators and their sessions; only hashes are stored |
| `beats`, `beat_licenses` | Beat catalogue and the licence tiers sold with each beat |
| `sound_kits`, `categories`, `license_templates` | Sound kits, catalogue categories, reusable licence tiers |
| `services` | Engineering services shown on the site and booking form |
| `site_content`, `site_settings` | Editable page sections and store settings |
| `orders`, `order_items` | Orders; each line keeps a snapshot of the title, terms and private files it delivered |
| `payments` | One transaction per order, with the verification details |
| `download_tokens` | One link per private file: expiry, download limit, revocation |
| `bookings` | Studio session requests, approved one per date/time slot |
| `email_deliveries` | Every message the site would send, with its status |
| `activity_logs` | Audit trail of administrator actions |
| `media_files` | The media library behind the administration screens |

Money is `numeric(12,2)` in Rwandan francs, timestamps are `timestamptz`, and
`updated_at` is maintained by triggers. Order lines keep their record when a
product is deleted later; a product with historical orders is archived rather
than removed.

To change the schema, add a new file such as
`server/db/migrations/0002_add_column.sql`. Each file runs once, inside a
transaction, and its checksum is verified on later starts, so never edit a
migration that has already been applied.

## The API

The front end calls exactly these, and nothing else:

| Endpoint | What it does |
| --- | --- |
| `GET /api/public-catalog?type=init` | Beats, kits, categories, services, page content, settings |
| `GET /api/public-catalog?type=beat\|kit&slug=...` | One product with its licences / related products |
| `POST /api/public-catalog` | `record_play` counter |
| `GET/POST /api/admin-auth` | Who am I, login, logout, change password |
| `GET/POST/PUT/DELETE /api/bookings` | Public requests; administration list, status changes, deletion |
| `GET/POST /api/checkout` | Order status by access token, cart validation, order creation |
| `POST /api/payments-webhook` | Signed payment verification (and admin refund/reverify) |
| `GET /api/download` | Customer download by token; administrator link by media id |
| `GET/POST/PUT/DELETE /api/admin-manage?resource=...` | overview, beats, kits, categories, license_templates, orders, payments, customers, deliveries, content, settings, activity |
| `GET/POST/DELETE /api/admin-upload` | Media library: list, signed two-step upload, delete |
| `PUT /api/storage/upload/<grant>` | The browser's direct upload, streamed to disk |
| `GET /api/storage/object/<grant>` | A private file, sent as an attachment |

Errors are `{ "error": "message" }` with an optional `code`; administration
endpoints expect `Authorization: Bearer <token>` from
`asap_sky_admin_token` in localStorage.

## Orders, payments and downloads

1. A visitor adds beats (with a licence tier) or kits to the cart and checks
   out with a name and email. The server re-prices everything from the
   catalogue; it never trusts the cart.
2. The order is created as **Pending** with a reference such as
   `SKY-ORD-MX67E1WE-1D75`, a secret access token and a `Pending`
   transaction. Without gateway credentials the response says so plainly: no
   payment is simulated and no download is issued.
3. The order page (`/order-status` with the reference and access token) shows
   the status. Download links appear only after the payment is verified.
4. Verification happens in `/api/payments-webhook`, which refuses every
   message unless `FLUTTERWAVE_WEBHOOK_HASH` (or `PAYMENT_WEBHOOK_SECRET`) is
   set and the `verif-hash` header matches it, and only accepts a transaction
   that is still Pending. That single step marks the order **Successful**,
   creates one download token per private file (7-day expiry, 5 attempts),
   and records the receipt e-mail.
5. Each download token is checked, counted and redirected to a two-minute
   signed link. Expired, revoked and exhausted links get their own status
   codes (410, 403, 429).

To go live with real payments, set the Flutterwave or DPO Pay keys and the
webhook secret described in `.env.example`. The administration area can
re-issue or revoke individual download links and resend e-mail records;
`refund` and `reverify` also require gateway credentials and refuse without
them. Without e-mail credentials, outgoing messages are stored as
`Blocked — SMTP Not Configured` instead of being lost.

## Media uploads

The administration screens upload in two steps: `create_upload_url` returns a
short-lived signed URL, the browser PUTs the file straight to it (so a 250 MB
master never passes through a JSON body), then `confirm_upload` registers the
file with its size as it exists on disk. Each category has its own limits:
artwork and site images 15 MB, studio photos 20 MB, previews and kit demos
40 MB, beat masters 250 MB, kit archives 500 MB — with allowed file formats
per category. Private categories are stored in `uploads/private` and have no
public address at all.

## Security

- Passwords: scrypt (N=2^16) with a per-user salt; verification is constant-time,
  and unknown usernames are still checked against a dummy hash.
- Sign-in: per-address attempt limiting; sessions are random tokens whose
  SHA-256 is stored, expiring after `ADMIN_SESSION_TTL_HOURS` (default 24).
- Administration: one guard on every private endpoint; a forced password
  change blocks everything else until it is done (`PASSWORD_CHANGE_REQUIRED`).
- Files: private buckets are never served statically; every release goes
  through a signed, expiring, counted link issued only for a verified payment.
- Payments: webhook signatures are compared in constant time; nothing in the
  browser can mark an order paid.
- Public forms (bookings, checkout) are rate limited per address.
- Helmet sets the usual headers, including a strict Content-Security-Policy.
- `.env` is git-ignored. Keep real credentials out of the repository.

## Configuration

All settings are optional; the defaults are enough for a local run. Copy
`.env.example` to `.env` to change them.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port for the API and the React app |
| `NODE_ENV` | `development` | `production` serves the built client with a strict CSP |
| `DATABASE_URL` | empty | PostgreSQL connection string; empty uses the embedded engine |
| `ADMIN_SESSION_TTL_HOURS` | `24` | How long an administrator login lasts |
| `TRUST_PROXY` | `false` | Set `true` behind a reverse proxy |
| `AUTO_MIGRATE` | `true` | Set `false` to skip migrations at start-up |
| `STORAGE_SIGNING_KEY` | random per run | Secret for signed upload/download links |
| `FLUTTERWAVE_WEBHOOK_HASH` / `PAYMENT_WEBHOOK_SECRET` | empty | Required before any payment webhook is accepted |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_NAME` | empty | Used by `db:seed` and `admin:reset` to create or reset an admin without prompts |
| `PUBLIC_WRITE_LIMIT`, `PUBLIC_WRITE_WINDOW_MS` | `60` / `5 min` | Public form rate limit |

## Tests

```bash
npm test
```

`server/tests/api.test.ts` runs the Express app against an in-memory
PostgreSQL instance and covers the public catalogue and its sanitisation,
administrator sign-in (including the forced password change), bookings with
double-booking protection, checkout and signed webhook verification, download
limits and expiry, the administration resources, and the two-step media upload
with its size and format rules.
