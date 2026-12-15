# PR 6 · Report pins on the map, linked selection

Issue #6. Plan and colours approved by the user on 2026-12-15 (colours option A).

## Scope

Ships: one pin per report on the satellite map, coloured by type and sized by severity, grouped into numbered clusters when zoomed out. Clicking a pin opens that report in the panel; a report picked in the panel gets a ring on its pin and the map moves to it when needed. A small legend. Out: disaster zone shading and the flash banner (#10), one shared `/api/reports` poll for the panel, village popup and pins (later item; pins add a third 10 s poll for now), keyboard access to pins themselves (keyboard users pick reports in the panel, and the ring follows).

## Prompt for `codex exec`

> Build issue #6 (report pins on the map) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-06-report-pins.md` as the spec. Touch only the files it lists. Run `npm run lint`, `npm run typecheck` and `npm run build`, and fix anything that fails before you finish (`npm test` may not run in your sandbox; still write the tests).

## Files

| File | What it does |
|---|---|
| `components/map/layers/reports.ts` (new) | Pure helpers: the pin GeoJSON, radius by severity, layer ids, the "should the map move" decision. No React, no MapLibre import except types. |
| `components/map/layers/ReportPins.tsx` (new) | The layer: source, pin/cluster/ring layers, click handlers, selection follow, legend. Rendered as a child of `<SatelliteMap>`, gets the map from `useMap()`. |
| `components/map/layers/reports.test.ts` (new) | Node test runner tests for the helpers. |
| `components/map/layers/VillagePopup.tsx` | Both click handlers ignore pins and clusters. Hover opens the popup after a 500 ms delay on bare village ground. |
| `app/page.tsx` | One allowed change: add `<ReportPins />` after `<VillagePopup />`. |
| `styles/tokens.css` | Already done, do not change: `--color-pin-sighting`, `--color-pin-conflict`, `--color-pin-crop-damage`, `--color-pin-disaster`. |

Read-only reuse, do not edit: `components/reports/helpers.ts` (`readFilters`, `filterReports`, `labels`, `validReportId`), `components/reports/useReports.ts`, `components/reports/useSelectedReport.ts` (`replaceQuery`), `components/map/layers/villagePopup.ts` (`reportHref`), `components/map/region.ts`. No new npm dependencies; no changes to `lib/`, the API, the database or `components/reports/`.

## Data

- `useReports<{ reports: Report[] }>("/api/reports", true)`, same as the panel and the village popup.
- Pins show exactly the panel's list: `filterReports(rows, readFilters(useSearchParams()), snapshot.now)`. All filters apply (type, severity, status, village, time range).
- Helper `pinFeatures(rows: Report[])` returns a GeoJSON `FeatureCollection` of points at `[lng, lat]` with properties `id`, `type`, `severity`, `radius`.
- `PIN_RADIUS = { low: 5, medium: 7, high: 9, critical: 12 }` (px).
- Selected report = `validReportId(search.get("report"))`. Clicking a pin writes `replaceQuery(reportHref(window.location.search, id))`, so every other param stays.
- Loading or failed fetch: no pins, no error UI on the map (the panel already shows the state). Keep the last pins while a later poll fails.

## Behaviour

- **Source:** one geojson source `report-pins` with `cluster: true`, `clusterRadius: 36`, `clusterMaxZoom: 13` (export these as constants). Update it with `setData` when the filtered rows change; do not remove and re-add layers on every poll.
- **Layers, bottom to top**, added on top of the map labels so village names do not hide nearby pins (user decision, 2026-12-15):
  1. `report-clusters`: circles, fill `--color-forest-900`, 1.5 px `--color-panel` stroke, radius 14 / 18 / 22 for counts under 10 / under 30 / 30 and up.
  2. `report-cluster-count`: the count, `Noto Sans Regular` (the only font the style has), 12 px, `--color-panel`.
  3. `report-pins`: unclustered points, fill from the four pin tokens by `type` (a `match` expression), radius from the `radius` property, 1 px `--color-forest-900` stroke.
  4. `report-pin-ring`: the selected report only, on its own small non-clustered source `report-pin-selection`. Two circles: radius `radius + 4`, no fill, 2.5 px `--color-panel` stroke; and radius `radius + 6`, no fill, 1 px `--color-forest-900` stroke, so it shows on pale and dark ground. Empty when nothing is selected or the selected report is filtered out.
  - Read token colours with `getComputedStyle(map.getContainer())`, like `geography.ts`.
  - Clean up every layer, source and listener on unmount, checking `getLayer` / `getSource` first. Remove the layers in a `useLayoutEffect` cleanup, as `VillagePopup` does, so they go before `GeographyLayer` removes anything.
- **Village hover:** The popup opens only after the mouse rests for 500 ms on bare village ground. This keeps the popup from covering pins as the mouse moves toward them (user decision, 2026-12-15).
- **Clicks:**
  - Pin: select the report (see Data). Pointer cursor over pins and clusters.
  - Cluster: `await source.getClusterExpansionZoom(clusterId)` (MapLibre 5 returns a promise), then `easeTo` the cluster centre at that zoom.
  - `VillagePopup.tsx`: in `show` (click events only) and in `outside`, return early when `map.queryRenderedFeatures(event.point, { layers })` finds a feature on any pin or cluster layer that exists (filter the ids with `map.getLayer`). Import the layer ids from `reports.ts`. Result: a pin click neither opens nor closes the village popup, and a click on bare village ground still opens it.
- **Following the panel:** when the selected id changes (not on every poll), and the report is in the filtered list:
  - If its point is off-screen (outside the map minus a 40 px margin) or the map zoom is at or below `clusterMaxZoom`, `easeTo` the point at zoom `max(current zoom, clusterMaxZoom + 1)`. Otherwise do nothing. This is the pure helper `revealTarget(point, view, zoom)` returning `null` or `{ center, zoom }`.
  - A pin click is already on screen and unclustered, so the map does not move.
  - Respect `prefers-reduced-motion`: use `jumpTo` instead of `easeTo`.
- **Legend:** a MapLibre control at `top-left` (`map.addControl` with your own `IControl` whose container gets the usual `maplibregl-ctrl` class, and render into it with `createPortal`). The geography labels already avoid `.maplibregl-ctrl` boxes. Contents: the four types (dot in its colour plus `labels[type]`), then one row of the four sizes as dots with the text "Size: low to critical". Below 640 px wide (`sm`), it is a "Legend" button (44 px tall, `aria-expanded`, `aria-controls`) that shows and hides the same box. Remove the control on unmount.
- **Accessibility:** pins are canvas; do not add focusable elements per pin. Legend dots are `aria-hidden`; the text carries the meaning.
- **Browser APIs passed as dependencies must be wrapped** (`(i, o) => fetch(i, o)`).

## Look

Plain operations UI, same as the panel and popup: `bg-panel`, `border-border`, `text-text`, `text-muted`, forest greens, 14 px text (legend may be 13 px). No gradients, decorative shadows, pills, emoji, middle dots, or uppercase tracked labels. `--color-alert` is not used by pins. Visible focus ring on the legend button. Never write real OSM place names in code or copy.

## Done when

1. Pins show in the right colour and size, cluster when zoomed out, and a cluster click zooms in until it splits.
2. A pin click opens that report in the panel and keeps the filters in the URL; picking a report in the panel rings its pin and moves the map only when needed.
3. A pin click does not open or close the village popup; a village click still works.
4. Changing the panel's filters changes the pins.
5. Tests for `pinFeatures` (coordinates order, properties, radius per severity, empty list) and `revealTarget` (on screen and zoomed in: null; off screen: moves; clustered zoom: zooms past `clusterMaxZoom`; keeps a higher zoom).
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
