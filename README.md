# Wildlife reserve dashboard

A satellite-map dashboard for wildlife and disaster reports across 10 fictional villages beside a tiger reserve. Visitors can view reports, and forest department staff can edit them.

## Requirements

- Node.js 22 or newer

## Setup

```sh
npm install
npm run dev
```

Open `http://localhost:3000`.

## Scripts

- `npm run dev` — start the development server.
- `npm run build` — build for production.
- `npm run start` — serve the production build.
- `npm run lint` — run ESLint.
- `npm run typecheck` — check TypeScript without emitting files.

See the [design document](docs/superpowers/specs/2026-12-12-wildlife-dashboard-rebuild-design.md).

Changes go through a branch and PR; CI must pass.

## Data

Reports live in Postgres (Neon, through the Vercel Marketplace). Copy `.env.example` to `.env.local` and set `DATABASE_URL` (or run `vercel env pull .env.local` once the project is linked), then:

```sh
npm run db:migrate   # create or update the tables; safe to re-run
npm run db:seed      # fill an empty table with ~60 reports from the past 14 days. Reruns do nothing.
npm run db:seed -- --reset  # replace all reports
```

## Reports API

- `GET /api/reports`: newest first. Filters: `type`, `severity`, `status`, `village` (comma-separated or repeated), `since`, `until` (ISO times) and `hours` (last N hours).
- `GET /api/reports/:id`: one report with its status timeline.
- `PATCH /api/reports/:id/status` accepts JSON such as `{"status":"resolved"}` from signed-in staff on the same origin. The timeline records the staff name.

Shared types are in `lib/types.ts`. The seed's village and zone ids in `db/seed-places.ts` are provisional until the geography PR draws the real shapes.

## Staff sign-in

Run `npm run db:migrate` before adding staff. Generate a private random value with
`openssl rand -hex 32` and set `SESSION_SECRET` in local and deployment environments
(minimum 32 characters). Keep it consistent across servers. Rotating it invalidates
all 12-hour sessions. Visitors can still browse without a secret.

```sh
npm run staff -- add "Asha"
npm run staff -- list
npm run staff -- remove "Asha"
```

Add prints a private setup key and link. Enter the key in the staff member's
authenticator app and delete the output. Use the name and a fresh six-digit code
at `/sign-in`. Names are case-insensitive and the limit is five staff. Removal
blocks further changes immediately. Configure the trusted reverse proxy to overwrite
the first `X-Forwarded-For` value with the client IP for sign-in rate limiting.
