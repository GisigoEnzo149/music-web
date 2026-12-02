# A$AP Sky — beats, sound kits and studio services

A beat marketplace, digital sound-kit store and studio-services site for an
independent producer. React front end, Express API and PostgreSQL, served from
one process and able to run completely on your own machine.

- **Front end:** React 19, TypeScript, Vite, Tailwind CSS, React Router
- **API:** Express 5, TypeScript, Zod validation
- **Database:** PostgreSQL. With no `DATABASE_URL` set, the app uses an
  embedded PostgreSQL engine (PGlite) that keeps the database in
  `data/pglite`, so nothing has to be installed. Point `DATABASE_URL` at a
  normal PostgreSQL server and the same SQL and migrations run there instead.

## Run it locally

Requirements: Node.js 20.19+ or 22.12+ and npm. No database server is needed.

```bash
npm install
npm run db:seed   # creates the database, applies migrations, adds demo content
npm run dev       # http://localhost:3000
```

Then open <http://localhost:3000>. To manage the site, open
<http://localhost:3000/admin> and create the first admin account. That setup
step is offered only once, while no admin exists.

`npm run db:seed` adds six demo beats, three sound kits and three services with
generated placeholder audio so the store is not empty. They are ordinary rows:
delete them from the admin area when you add your own. To start with an empty
store instead, run `npm run db:seed -- --no-demo`.

### Using a real PostgreSQL server

```bash
docker compose up -d
```

Then copy `.env.example` to `.env` and set:

```env
DATABASE_URL=postgresql://asapsky:local_dev_only@localhost:5432/asapsky
```

The app applies pending migrations on every start. The embedded engine and a
standalone server cannot be open at the same time by two processes; with the
embedded engine, stop the app before running `db:seed` or `admin:reset`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API and React app with hot reload on port 3000 |
| `npm run build` | Type-checks and builds the client (`client/dist/`) and server (`dist-server/`) |
| `npm start` | Runs the production build (`npm run build` first) |
| `npm run db:migrate` | Applies pending SQL migrations |
| `npm run db:seed` | Migrations, optional admin from the environment, demo content |
| `npm run admin:reset` | Resets an admin password and unlocks the account |
| `npm test` | API tests and browser smoke tests |
| `npm run typecheck` | TypeScript across client, server and tests |
| `npm run lint` | ESLint |

## How it is organised

The front end and the back end each have their own folder.

```
client/                 Everything the browser runs (React)
  index.html            Page shell; loads /theme.js before first paint
  public/               Static files (theme bootstrap, favicon)
  src/
    components/         Shared UI (cards, player bar, layouts, form controls)
    context/            Theme, admin session, cart and audio player state
    lib/                API client, formatting, small hooks
    pages/              Storefront pages and pages/admin/*
  tests/                Browser smoke tests (jsdom)
server/                 Everything that runs on the machine (Express + database)
  index.ts              Entry point: migrations, then the HTTP server
  app.ts                Express app, security headers, error handler
  routes/               auth, catalog, orders, inquiries, admin
  auth.ts               Sessions and the requireAuth middleware
  uploads.ts            File upload rules and storage helpers
  validation.ts         Zod schemas for every request body
  db/
    migrations/         Numbered SQL files applied in order
    seed.ts             Migrations plus demo content
    reset-admin.ts      Password reset from the terminal
  lib/                  Database access, config, password hashing, paths
  tests/                API tests (supertest)
shared/                 Code used by both the API and the browser
uploads/public/         Previews and cover images, served to visitors
uploads/private/        Download files, released only to paid orders
data/pglite/            Embedded database (created at runtime, git-ignored)
```

Both halves are installed and run together from the one `package.json` at the
project root: `npm install` once, then `npm run dev` starts the API and serves
the React app from the same port.

## The database

Everything is in `server/db/migrations/0001_init.sql`.

| Table | Purpose |
| --- | --- |
| `users` | Admin accounts: email, scrypt password hash, failed-attempt counter, lock expiry |
| `sessions` | Sign-in sessions; only a hash of the cookie token is stored |
| `beats` | Beat catalogue, preview and download file, price, genre, BPM, key |
| `kits` | Sound kits with their private archive |
| `services` | Studio services shown on the site and in the quote form |
| `orders`, `order_items` | Customer orders; each line keeps a snapshot of the title and price |
| `inquiries` | Quote and booking requests from the services page |

Prices are `numeric(10,2)`, keys are UUIDs, and `updated_at` is maintained by
triggers. Order lines keep their record when a product is deleted later.

To change the schema, add a new file such as `server/db/migrations/0002_add_column.sql`.
Each file runs once, inside a transaction, and its checksum is verified on
later starts, so never edit a migration that has already been applied.

## Admin area

`/admin` has a dashboard, and pages for beats, sound kits, services, orders,
inquiries and the account. Uploads are checked by type and size: audio previews
up to 60 MB, images up to 5 MB, download archives up to 300 MB.

The first visit asks for the admin name, email and password. Passwords must be
at least 10 characters and are stored as salted scrypt hashes. Eight failed
sign-in attempts lock the account for 15 minutes. Changing the password signs
out every other device. If the password is forgotten or the account is locked,
stop the app and run `npm run admin:reset`.

## Orders and downloads

1. A visitor adds beats or kits to the cart and places an order with a name
   and email. The server looks up the prices itself; it never trusts the cart.
2. The order is saved as **pending** with a reference such as
   `SKY-20261201-7Q2K9X`. The customer can reopen it at `/orders` with the
   reference and the same email.
3. Once payment arrives, mark the order **paid** in the admin area. That is
   what unlocks the download buttons on the order page.

No card processing is built in. Adding a payment provider (Stripe, PayPal and
so on) means creating the order first, taking payment, and then marking the
order paid from a verified webhook or from the admin area.

## Security

- Passwords: scrypt with a per-user salt; verification is constant-time.
- Sessions: HttpOnly, SameSite=Lax cookie, Secure over HTTPS, expiring after
  `SESSION_TTL_HOURS` (default 168).
- Sign-in and order endpoints are rate limited.
- Helmet sets the usual headers, including a strict Content-Security-Policy in
  production.
- Files in `uploads/private` are never served as static files; they are
  streamed only after the order has been paid and the matching email supplied.
- `.env` is git-ignored. Keep real credentials out of the repository.

## Configuration

All settings are optional; the defaults are enough for a local run. Copy
`.env.example` to `.env` to change them.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Port for the API and the React app |
| `NODE_ENV` | `development` | `production` serves the built client with a strict CSP |
| `DATABASE_URL` | empty | PostgreSQL connection string; empty uses the embedded engine |
| `SESSION_TTL_HOURS` | `168` | How long an admin session lasts |
| `TRUST_PROXY` | `false` | Set `true` behind a reverse proxy |
| `AUTO_MIGRATE` | `true` | Set `false` to skip migrations at start-up |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | empty | Used by `db:seed` and `admin:reset` to create or reset an admin without prompts |

## Tests

```bash
npm test
```

`server/tests/api.test.ts` runs the Express app against an in-memory
PostgreSQL instance and covers setup, sign-in, lockout, password changes, the
storefront, admin CRUD and uploads, orders, paid downloads, inquiries and
statistics. `client/tests/client.test.tsx` renders the React app in jsdom
against a stand-in API and walks through the main pages, checkout and the
admin area.
