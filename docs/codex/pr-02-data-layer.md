# PR 2 · Data layer: reference for Codex

Issue #2. Design: `docs/superpowers/specs/2026-12-12-wildlife-dashboard-rebuild-design.md`.

The files listed below are a working, tested reference for this PR. Codex can use them as they are, or as the spec to build against. Either way, the result must pass every check under **Done when**.

## Prompt for `codex exec`

> Build issue #2 (data layer) for this Next.js 16 app. Read `AGENTS.md` first, and the route handler guide in `node_modules/next/dist/docs/app/api-reference/file-conventions/route.md` before writing routes. `cacheComponents` is on, so don't export `dynamic`, `revalidate` or `runtime` from routes.
> Use `docs/codex/pr-02-data-layer.md` as the spec and the files it lists as the reference. Touch only the files it lists. Don't rename or remove anything in `lib/types.ts`: later PRs depend on it. You may only add to it.
> Run `npm run lint`, `npm run typecheck`, `npm test` (with `TEST_DATABASE_URL` set to a throwaway database) and `npm run build`, and fix anything that fails before you finish.

## Files (owned by this PR)

| File | What it does |
|---|---|
| `lib/types.ts` | Shared enums and types: report types, severities, statuses, sources, 12 species, 4 hazards, `Report`, `StatusEvent`, `ReportFilters`. **Contract for every later PR.** |
| `lib/db.ts` | Lazy Postgres client from `DATABASE_URL` (`postgres` package). Server-only. |
| `db/schema.sql` | `reports` and `report_events` tables, enums, indexes, per-type check constraints. Idempotent. |
| `db/reports.ts` | `listReports(filters)` and `getReport(id)`. Server-only. |
| `db/seed-places.ts` | Provisional villages and zones. PR 4 replaces these with the real ones. |
| `db/seed-data.ts` | Pure, deterministic generator for 60 reports over 14 days. |
| `db/migrate.mts`, `db/seed.mts` | `npm run db:migrate`, `npm run db:seed`. |
| `app/api/reports/route.ts` | `GET /api/reports` with filters. |
| `app/api/reports/[id]/route.ts` | `GET /api/reports/:id` with its status timeline. |
| `app/api/reports/filters.ts` | Query string to `ReportFilters`, 400 on bad input. |
| `*.test.ts` beside each | Tests (see below). |
| `.github/workflows/ci.yml` | Adds a Postgres service and `npm test`. |

## Contracts later PRs rely on

- **`GET /api/reports`** returns `{ reports: Report[] }`, newest first, at most 500, `Cache-Control: no-store`. List filters `type`, `severity`, `status` and `village` take commas or repeated keys. `since` and `until` take ISO times, and `hours=N` means the last N hours. An unknown value gets `400 { error }`.
- **`GET /api/reports/:id`** returns `{ report: ReportWithEvents }`. Events come oldest first. A missing or non-UUID id gets `404 { error }`.
- **Zone ids** are `${village}-${kind}`, with kinds `residential`, `farmland`, `school-market`, `forest-edge` and `water`, plus `reserve-core`, `reserve-buffer` and `reserve-corridor`.
- **Staff fields:** `created_by_*` and `report_events.by_*` hold the Clerk user id and name. They're null for seed and simulator rows. PR 14 fills them.
- **No write routes here.** POST and status changes come with staff sign-in (PR 14), and are used by PR 5 and PR 7.

## Tests

- `app/api/reports/filters.test.ts` covers filter parsing.
- `db/seed-data.test.ts` checks that the seed is deterministic, that every field is valid, that type-specific fields are filled exactly when they should be, and that each status history is in order.
- `db/reports.db.test.ts` runs against a real database: the schema applies twice, every filter returns exactly the matching rows, timelines come back in order, and the check constraints reject bad rows. It **only uses `TEST_DATABASE_URL`**, because it wipes the tables, and it skips when that's unset.

## Done when

1. Neon is provisioned and connected: `vercel integration add neon`, then `vercel env pull .env.local` (gives `DATABASE_URL`).
2. `npm run db:migrate` and `npm run db:seed` both succeed against Neon, and running them again also succeeds.
3. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass locally and in CI.
4. `curl localhost:3000/api/reports?severity=critical` on `npm run dev` returns reports.
