# PR 5 · Reports panel (read-only)

Issue #5. Design: `docs/superpowers/specs/2026-12-12-wildlife-dashboard-rebuild-design.md` (read "Design direction", "How reports are organized" and "Live updates").

## Scope

Ships: the reports list, filters with counts, grouping, and a detail panel with the status timeline. Visitors and staff see the same thing.

Not in this PR (agreed split): status-change buttons. They need staff sign-in and a protected write route, which come with issue #14; the buttons are added right after it. Leave one clearly marked spot in the detail panel where they will go, but render nothing there now. Also out: map pins (#6), the log form (#7), species icons (#8), alerts banner (#10).

## Prompt for `codex exec`

> Build issue #5 (reports panel, read-only) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-05-reports-panel.md` as the spec. Touch only the files it lists. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, and fix anything that fails before you finish.

## Files

| File | What it does |
|---|---|
| `components/reports/*` | Everything in this PR: panel, list, filters, grouping, detail, helpers, tests. |
| `app/page.tsx` | One allowed change: the `<aside>` renders `<ReportsPanel />` instead of the "No reports yet." placeholder. Keep the layout classes. |

No new npm dependencies. No changes to `lib/types.ts`, the API or the database.

## Data

- `GET /api/reports` returns `{ reports: Report[] }` (newest first, see `db/reports.ts`). Fetch all reports once per poll without query parameters. Apply all filters and count every option in the browser. Revisit client-side filtering when the dataset grows past a few thousand rows.
- `GET /api/reports/:id` returns one `ReportWithEvents` (the status timeline). Fetch it when a report is selected.
- Live updates: poll the list every 10 seconds while the tab is visible (pause when hidden). Keep the selection and filters across polls; don't flash or jump the list.
- Names: village names and zone labels come from `data/geo` (`VILLAGES`, zone `name`/`kind`), never raw ids in the UI. Human labels for types, severities, statuses, sources, species and hazards live in one helper file in `components/reports/` (e.g. "Human–wildlife conflict", "Asian elephant", "Flash flood", "Villager call").

## Behaviour

- **Filters:** type, severity, status, village (multi-select each) and time range (24 h, 7 days, 30 days, all; default 7 days). Every option shows its count given the other active filters. A "Clear filters" action appears when any filter is set. Filters live in the URL query (`?type=…&severity=…`), so a filtered view can be shared and survives reload.
- **Grouping:** none (default), village, zone or type. Group headers show the name and count; reserve zones group under "Tiger reserve".
- **List item:** one line of subject (species / crop + animal / hazard), then place (village · zone), relative time ("12 min ago", absolute time in a `title`/`<time>`), severity and status as small text badges. Critical and high severity are visible at a glance without shouting. Keyboard: the list is navigable, Enter opens the detail.
- **Selection:** the selected report id lives in the URL as `?report=<id>`, so the map pins (#6) can read and set it later. Export a small hook from `components/reports/` (e.g. `useSelectedReport()`) that reads/writes it.
- **Detail panel:** slides over the list inside the left panel (desktop) and opens below the map on phones; a clear Back/close control and Escape close it. Shows every field from "How reports are organized", the summary, coordinates, who logged it (or "Seed data"), and a status timeline (status, time, who) in order. Leave the marked spot for the #14 status buttons.
- **States:** loading (a quiet skeleton, no spinner for short loads), empty ("No reports match these filters" + Clear filters), and fetch error (plain message + Retry). Never invent numbers.

## Look

Calm forest-department operations screen, not a startup page. Colours only from `styles/tokens.css` (greens, page/panel/border/text/muted; `--color-alert` only for critical). One font (Inter, already set). No gradients, glows, shadows-for-decoration, pill-shaped everything, emoji, or uppercase tracked labels. Dense but readable: 14 px body text, clear hierarchy, 44 px touch targets on phones. Visible focus rings. Works at 375 px with no sideways scroll.

## Done when

1. Filters, counts, grouping, detail and timeline work against the seeded database (60 reports).
2. Tests (node test runner, like the rest of the repo) for the pure helpers: filtering, counting with other filters applied, grouping, URL query read/write, labels, relative time.
3. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
