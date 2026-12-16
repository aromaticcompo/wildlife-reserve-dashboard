# Wildlife reserve dashboard

Forest staff log wildlife and disaster reports, and visitors explore them on a satellite map of the reserve edge. All place names are fictional.

[Browse the live dashboard](https://wildlife-reserve-dashboard.vercel.app) without signing in. A simulator runs on a 15-minute schedule to add demo reports and advance their status.

## Screenshots

<img src="docs/screenshots/overview.jpg" width="100%" alt="Desktop dashboard with the reports list beside the satellite map">

Desktop overview

![An open report showing its status timeline](docs/screenshots/report-details.jpg)

Report details

![Village popup showing crop damage for the selected time range](docs/screenshots/village-popup.jpg)

Village crop damage summary

<img src="docs/screenshots/phone.jpg" width="375" alt="Satellite map and reports panel on a phone">

Phone layout

## Features

- Explore villages, farmland, forest edges and wildlife corridors on the satellite map.
- Zoom in to separate clustered pins. Select a pin or list row to open a report and its status timeline.
- Filter reports by type, severity, status, village, species and time range.
- Open a village popup to see crop damage over the selected time range.
- Shaded zones show unresolved disasters in range. A banner announces new unresolved Critical reports.
- The simulator adds reports and updates statuses throughout the day.
- Staff sign in with an authenticator app code. The dashboard records their name when they log a report or change its status.
- Browse on a phone or use the keyboard with visible focus and a “Skip to reports” link.

## Requirements

Use Node.js 22 or newer, npm and a PostgreSQL development database. Satellite imagery requires a MapTiler key.

## Setup

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and configure the variables below. Check that the database is for development before running any data commands.
3. Run `npm run db:migrate`. For sample reports, run `npm run db:seed`.
4. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

## Environment

- `DATABASE_URL` is the PostgreSQL connection string from your database provider. The server and database scripts use it.
- `NEXT_PUBLIC_MAPTILER_KEY` is a public key from MapTiler. The browser uses it to fetch satellite tiles.
- `SESSION_SECRET` is a private random value you generate to sign staff sessions. Visitors can browse without it.
- `DATABASE_TRANSPORT` is optional and for local use only. Set it to `websocket` to reach a Neon database over port 443 when your network blocks Postgres port 5432.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Build for production. |
| `npm run start` | Serve the production build. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Generate Next.js types and check TypeScript without emitting JavaScript. |
| `npm test` | Run all tests: `test:server`, then `test:dom`. CI runs this. |
| `npm run test:server` | Run the server and logic tests (`*.test.ts`) with the Node.js test runner. |
| `npm run test:dom` | Run the component tests (`*.dom.test.tsx`) in jsdom with a fake MapLibre; no network or database. |
| `npm run staff -- list` | List staff. The same script also supports `add` and `remove`. |
| `npm run db:migrate` | Apply the PostgreSQL schema. |
| `npm run db:seed` | Populate an empty reports table. |

## Data

`npm run db:migrate` applies [the schema](db/schema.sql). Then `npm run db:seed` creates 60 reports from the past 14 days, including their status histories. It skips seeding if any reports already exist.

**`npm run db:seed -- --reset` deletes all reports and their status histories, including staff reports, before reseeding.** Use it only on a disposable development database.

## Simulator

[vercel.json](vercel.json) schedules the private `POST /api/simulate` handler every 15 minutes on Vercel. The schedule does not run under `npm run dev`.

Each successful run adds one report and advances up to three unresolved seed or simulator reports by one status step. They must have gone more than 30 minutes without an update. Cleanup deletes only simulator-created reports older than four days. Runs skip work if another run holds the lock or the scheduled time is more than 30 minutes past.

## Reports API

- `GET /api/reports` returns up to 500 reports, newest first. Repeat `type`, `severity`, `status` or `village` (village ID) or separate values with commas. Use ISO dates or date-times for `since` and `until`. A positive decimal `hours` value within the supported date range overrides a valid `since` value. Species filtering happens in the dashboard.
- `GET /api/reports/:id` returns one report and its status timeline.

Both write routes require a same-origin request, a signed-in staff member and `Content-Type: application/json`.

### Log a report

`POST /api/reports` returns the new report with HTTP 201. Send `type`, `severity`, `source` and numeric `lng` and `lat` coordinates. The server derives the village and zone from the point, which must fall in a mapped village or reserve zone. The optional `summary` allows up to 500 characters after trimming and no null characters.

| Type | Additional required fields |
| --- | --- |
| `sighting`, `conflict` | `species` |
| `crop_damage` | `species`, `crop` and numeric `areaAcres` above zero and at most 9,999, rounding to at least 0.01 acres |
| `disaster` | `hazard` and `affectedZones`, a nonempty array of distinct zone IDs from the same village or, for a reserve point, the reserve |

Omit fields that do not apply to the type. See [the shared types](lib/types.ts) for accepted values and [the placement rules](components/report-form/place.ts) for eligible zones.

### Change a status

`PATCH /api/reports/:id/status` accepts JSON such as `{"status":"resolved"}`. Valid statuses are `new`, `acknowledged`, `responding` and `resolved`. The timeline records the staff member’s name. Sending the current status returns HTTP 409.

## Staff sign-in

Run `npm run db:migrate` before adding staff. Generate a private random value with
`openssl rand -hex 32` and set `SESSION_SECRET` in local and production environments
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

## Deployment

Merges to `main` deploy to [Vercel production](https://wildlife-reserve-dashboard.vercel.app). The Neon integration supplies `DATABASE_URL`.

Vercel sets `NEXT_PUBLIC_MAPTILER_KEY` for Preview and Production. The key is visible in the browser, so MapTiler restricts it by domain. Allow a new domain in MapTiler before switching to it.

Vercel sets `SESSION_SECRET` only in Production to keep staff sign-in disabled on preview links.

## Contributing

Read the [design document](docs/superpowers/specs/2026-12-12-wildlife-dashboard-rebuild-design.md). Make changes on a branch and open a pull request. CI must pass before merging.
