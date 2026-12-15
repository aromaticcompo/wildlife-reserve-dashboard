# PR 22 · Village popup on the map

Issue #22. Scope confirmed on the issue (option A, latest 3 reports).

## Scope

Ships: a popup over a village on the map with its open report count and latest 3 reports, opened by hover (mouse), tap (touch) or keyboard. Out: report pins (#6), status buttons (#14), sharing one report fetch between the panel and the map (later issue).

## Prompt for `codex exec`

> Build issue #22 (village popup on the map) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-22-village-popup.md` as the spec. Touch only the files it lists. Run `npm run lint`, `npm run typecheck` and `npm run build`, and fix anything that fails before you finish (`npm test` may not run in your sandbox; still write the tests).

## Files

| File | What it does |
|---|---|
| `components/map/layers/VillagePopup.tsx` (new) | The layer: hit areas, popup, keyboard buttons. Rendered as a child of `<SatelliteMap>`, gets the map from `useMap()`. |
| `components/map/layers/villagePopup.ts` (new) | Pure helpers: summary for one village, link URLs. |
| `components/map/layers/villagePopup.test.ts` (new) | Node test runner tests for the helpers. |
| `app/page.tsx` | One allowed change: add `<VillagePopup />` after `<GeographySummary />`. |

Read-only reuse, do not edit: `components/reports/helpers.ts` (`readFilters`, `filterReports`, `subject`, `place`, `labels`, `relativeTime`, `optionLabel`), `components/reports/useReports.ts`, `components/reports/useSelectedReport.ts` (`replaceQuery`), `data/geo` (`villages`, `VILLAGES`), `components/map/layers/geography.ts` (`TOP_GEOGRAPHY_LAYER`, source `geo-villages`). No new npm dependencies; no changes to `lib/`, the API, the database or `components/reports/`.

## Data

- `useReports<{ reports: Report[] }>("/api/reports", true)`: same endpoint and poll as the panel (the double poll is accepted for now).
- Time range = the panel's current range: `readFilters(useSearchParams()).hours`. Only the time range applies; ignore the panel's type/severity/status/village filters.
- Helper `villageSummary(rows, villageId, hours, now)` returns `{ open: number, latest: Report[] }`:
  - rows = reports with `village === villageId` inside the time range (reuse `filterReports` with only `hours` set).
  - `open` = those with `status !== "resolved"`.
  - `latest` = up to 3 of those, newest `reportedAt` first, any status.
- Helper `villageHref(search, villageId)` and `reportHref(search, reportId)` return new query strings built from the current one: the village link sets `village` to exactly that one village and drops `report`; the report link sets `report` and keeps everything else.

## Behaviour

- **Hit areas:** add a `fill` layer on source `geo-villages` with `fill-opacity: 0` (filter `kind == "village"`), placed below `TOP_GEOGRAPHY_LAYER`. Use it with `map.on("mousemove"/"click", layerId, ...)`. Clean up the layer and every listener on unmount, the same way `geography.ts` does (check `getLayer` before removing). Wait for the geography source to exist; render `VillagePopup` after `GeographyLayer` so it does.
- **Mouse:** entering a village opens its popup at the village label point (`properties.label`), pointer cursor over villages. Moving from the village into the popup keeps it open; leaving both closes it after ~200 ms. Moving to another village switches.
- **Touch:** a tap on a village opens it (use `click`). A tap on the map outside any village or the popup closes it. A tap on another village switches.
- **Keyboard:** one focusable `<button>` per village, positioned over its label point (MapLibre `Marker` with a DOM element, or absolutely positioned buttons updated on `move`). Visually hidden until focused, then a visible focus ring around the label. `aria-label` "Show reports for <village>", `aria-expanded`, `aria-controls` pointing at the popup. Enter/Space opens; Escape closes and returns focus to the button; Tab moves into the popup's links. Order follows `VILLAGES`.
- **Popup:** a DOM element on the map (MapLibre `Popup` with `closeButton: false`, or your own absolutely positioned box), `role="dialog"`, labelled by the village name. Contents:
  1. Village name (heading), then "N open reports" (or "No open reports") and the range, e.g. "in the last 7 days" / "across all time".
  2. Up to 3 reports as links/buttons: subject, zone (`place(r.zone)`), severity and status labels, relative time (`<time dateTime>` with absolute time in `title`). Activating one calls `replaceQuery` with `reportHref` so the panel opens its detail. Empty: "No reports in this range".
  3. "Show in reports" link that calls `replaceQuery` with `villageHref`.
  - Loading: "Loading reports" text, never invented numbers. Fetch failed: "Reports could not load" (no retry button needed here).
  - Must stay inside the map at 375 px wide (max width ~280 px, MapLibre anchor auto is fine).
- **Accessibility:** keep `GeographySummary` as is. Nothing in the popup traps focus.
- **Browser APIs passed as dependencies must be wrapped** (`(i, o) => fetch(i, o)`); calling a bare `window.fetch` reference throws "Illegal invocation".

## Look

Plain operations UI, same as the reports panel: `bg-panel`, `border-border`, `text-text`, `text-muted`, forest greens, `--color-alert` only for critical severity. 14 px text, no gradients, shadows-for-decoration, pills, emoji, middle dots, uppercase tracked labels. 44 px touch targets for the report rows and "Show in reports" on phones. Visible focus rings. Never write real OSM place names in code or copy; names come from `data/geo`.

## Done when

1. Hover, tap and keyboard each open the right village's popup; both kinds of link update the URL and the panel reacts.
2. Tests for `villageSummary` (village match, time range, open count excludes resolved, newest 3 only, empty) and the two href helpers (keeps other params, replaces village, drops/sets report).
3. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
