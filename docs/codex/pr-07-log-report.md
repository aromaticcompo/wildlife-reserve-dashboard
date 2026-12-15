# PR 7 · Log a report (staff only)

Issue #7. Plan approved by the user on 2026-12-15: the form opens inside the reports panel (option A).

## Scope

Ships: signed-in staff log a new report from the reports panel; a click on the map (or a place list for keyboard users) sets where it happened; the server checks sign-in, origin and every field, works out the village and zone from the point itself, and saves the report with a first "New" timeline entry. Out: editing or deleting reports, photos, the species catalog with icons (#8), disaster zone shading (#10), any restyle (#26).

## Prompt for `codex exec`

> Build issue #7 (log a report, staff only) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-07-log-report.md` as the spec. Touch only the files it lists. Run `npm run lint`, `npm run typecheck` and `npm run build`, and fix anything that fails before you finish (`npm test` may not run in your sandbox, and nothing may touch the database; still write the tests).

## Files

| File | What it does |
|---|---|
| `components/report-form/ReportForm.tsx` (new) | The form shown in the panel. |
| `components/report-form/PlacePicker.tsx` (new) | Map layer: while placing, a map click sets the point and draws a marker. Child of `<SatelliteMap>`, gets the map from `useMap()`. |
| `components/report-form/place.ts` (new) | Pure helpers: `placeAt`, the URL helpers, `zoneChoices`. Shared by client and server, so no `server-only` and no React. |
| `components/report-form/place.test.ts` (new) | Node tests for the helpers. |
| `app/api/reports/new-report.ts` (new) | Pure `parseNewReport(body)`: validation, returns the insert input or throws `BadRequest` (reuse the class from `./filters`). |
| `app/api/reports/new-report.test.ts` (new) | Node tests for it. |
| `app/api/reports/route.ts` | Add `POST`. Leave `GET` as is. |
| `app/api/reports/post.test.ts` (new) | Route tests that need no database: 403 foreign origin, 401 no session, 400 wrong content type. |
| `db/reports.ts` | Add `createReport(input, staff)`. Change nothing else. |
| `lib/types.ts` | Add only: `export const CROPS = ["paddy", "banana", "sugarcane", "maize", "ragi", "groundnut", "sweet potato", "tomato", "beans"] as const;` (the crops the seed uses). |
| `components/reports/ReportsPanel.tsx` | Add the "Log a report" button for staff and show `<ReportForm>` in place of the list while logging. Nothing else. |
| `components/map/layers/ReportPins.tsx`, `components/map/layers/VillagePopup.tsx` | One guard each: ignore map clicks (pins, clusters, villages) and village hover while placing. Use `isPlacing()` from `place.ts`. |
| `app/page.tsx` | One allowed change: add `<PlacePicker />` after `<ReportPins />`. |

Reuse, do not edit: `lib/auth.ts` (`requireStaff`, `sameOrigin`), `data/geo` (`zones`, `reserve`, `inside`, `zoneById`, `VILLAGES`), `components/reports/helpers.ts` (`labels`, `place`, `optionLabel`, `cropLabel`), `components/reports/useSelectedReport.ts` (`replaceQuery`), `app/api/reports/[id]/status/route.ts` (copy its error shape and checks). No new npm dependencies. No schema change: `db/schema.sql` already has every column and check.

## URL state

Logging mode and the chosen point live in the URL, like the rest of the page, so the map layer and the panel stay in step:

- `log=1`: logging mode. Set by the button; removed on Cancel and after saving. Setting it removes `report`.
- `at=<lng>,<lat>`: the chosen point, 6 decimals each.
- Helpers in `place.ts`: `isPlacing()` (reads `window.location.search`), `logHref(search)`, `pointHref(search, point)`, `doneHref(search, newId?)` (drops `log` and `at`, sets `report` when given), `readPoint(search)` (null when missing, malformed or not finite). All return `URLSearchParams` and keep every other param.

## Place

- `placeAt([lng, lat])` returns `{ village: string | null, zone: string } | null`:
  1. the first feature of `zones` (village zones, ids like `hosakoppa-farmland`) whose shape contains the point: `{ village: properties.village, zone: properties.id }`;
  2. otherwise the first `reserve` feature with kind `core`, `buffer` or `corridor` containing it: `{ village: null, zone: properties.id }`;
  3. otherwise `null`.
- `zoneChoices()` lists every zone a report can be in, for the keyboard place list: village zones grouped by village in `VILLAGES` order, then the three reserve zones, each `{ zone, label: place(zone), point: properties.label }`.
- `affectedChoices(zone)`: for disasters, the zones the user can tick: every zone of the same village, or the three reserve zones for a reserve zone.

## Map picker (`PlacePicker.tsx`)

- Only active while `log=1`. Crosshair cursor on the canvas while active.
- A map click sets `at` with `replaceQuery(pointHref(...))`, even on a pin or village. A click outside every zone still sets the point; the form then says it is outside the zones.
- Marker: a geojson source and two circle layers on top of the style, radius 7 with a 2.5 px `--color-panel` stroke and a 1 px `--color-forest-900` outer ring (same look as the selection ring), no fill. Shown whenever `at` is valid and `log=1`.
- Clean up the layers, source and listeners on unmount, as `ReportPins.tsx` does (layout-effect cleanup for layers).

## Form (`ReportForm.tsx`)

Order, top to bottom. Visible labels on every field, native controls, 44 px touch targets.

1. Heading "Log a report", and a "Cancel" button (back to the list, drops `log` and `at`, keeps filters).
2. **Place.** Text "Click the map to set the place" until a point is set; then `place(zone)` (e.g. "Hosakoppa, farmland") and the coordinates via `coordinates()` from helpers. A point outside every zone shows "That point is outside the villages and the reserve. Pick another." A select "Or choose a zone" with `zoneChoices()`: choosing one sets `at` to that zone's label point (this is the keyboard path).
3. **Type**: radio group of the four types with `labels`. No default.
4. **Type fields**:
   - sighting, conflict: Animal (select of `SPECIES` with `labels`), required.
   - crop damage: Crop (select of `CROPS`, shown with `cropLabel`), Area in acres (number, min 0.1, max 9999, step 0.1), Animal (select, required: the schema needs an animal for crop damage too).
   - disaster: Hazard (select of `HAZARDS` with `labels`), Affected zones (checkboxes from `affectedChoices(zone)`, the clicked zone ticked by default, at least one). Hidden until a place is set.
5. **Severity**: radio group of the four with `labels`. No default.
6. **Source**: select of `SOURCES` with `labels`, default `villager_call`.
7. **Summary**: textarea, optional, max 500 characters, with a live "N characters left" when under 50 left.
8. "Save report" submit button.

Behaviour:
- Validate on submit; show each error next to its field (`aria-describedby`, `aria-invalid`) and move focus to the first invalid field. Errors name what to do, e.g. "Choose a type", "Set the place on the map or choose a zone".
- While saving: button disabled and reads "Saving…"; fields stay.
- `POST /api/reports` with JSON (`credentials` default is fine). 201: `replaceQuery(doneHref(search, report.id))` so the panel opens the new report's detail and the pin ring shows, then call the panel's list `retry()` (pass it in as `onSaved`). 401: "Your sign-in has ended." with a link to `/sign-in`, keep the form. 400: show the server message at the top. Other or network failure: "The report could not be saved. Try again." Keep everything the user typed in every failure case.
- Wrap browser APIs passed as dependencies (`(i, o) => fetch(i, o)`).

## Panel (`ReportsPanel.tsx`)

- Staff only: a "Log a report" button in the panel's top row (next to "Show filters" / "Group by"). It sets `log=1` and drops `report`.
- While `log=1` and staff: render `<ReportForm onSaved={retry} />` instead of the list and detail. Without staff, ignore `log` (show the list as usual).
- Focus the form heading when it opens; return focus to the "Log a report" button on Cancel.

## API (`POST /api/reports`)

In this order, same JSON error shape and `Cache-Control: no-store` as the status route:
1. `sameOrigin` false: 403 "Request blocked."
2. `requireStaff` null: 401 "Sign in to log reports."
3. Content type not `application/json`: 400 "Expected JSON." Body not an object: 400.
4. `parseNewReport(body)`:
   - `type`, `severity`, `source` must be one of their lists; `species`, `hazard`, `crop` likewise when required and `null`/absent otherwise (matching the schema's checks: species for every type except disaster; crop and area only for crop damage; hazard and affected zones only for disaster).
   - `lng`, `lat` finite numbers; `placeAt([lng, lat])` must not be null. The server sets `village` and `zone` from `placeAt`; it ignores any village or zone in the body.
   - `areaAcres`: number, 0 < x ≤ 9999, rounded to 2 decimals.
   - `affectedZones`: non-empty, unique, every id in `affectedChoices(zone)`.
   - `summary`: string, trimmed, at most 500 characters; default "".
   - Unknown keys are ignored. Error messages are short and plain.
5. `createReport(input, staff)` in one transaction, like `setReportStatus`: re-check the staff row exists (`for key share`; missing means 401), insert the report with status `new`, `created_by_id`/`created_by_name` from the staff row, `reported_at` and `updated_at` = `clock_timestamp()`, then insert a `report_events` row (status `new`, by the staff, note null, same timestamp). Return the report via the existing `toReport`.
6. 201 `{ report }`. Unexpected errors: 500 "The report could not be saved. Try again."

## Look

Plain operations UI, the same as the panel today: `bg-panel`, `border-border`, `text-text`, `text-muted`, forest greens, 14 px text, `--color-alert` only for error text. No gradients, decorative shadows, pills, emoji, middle dots or uppercase tracked labels; no restyle of anything else (that is #26). Visible focus rings. Never write real OSM place names in code or copy; names come from `data/geo`.

## Done when

1. Signed-in staff can log a sighting in under 30 s: button, map click, type, animal, severity, save. The new report opens in the panel and its pin shows with the ring.
2. Each type saves with its own fields; the server rejects bad or missing fields with a 400 and the form keeps the input.
3. Without a session the API returns 401 and the button is not shown; a foreign origin gets 403.
4. While logging, map clicks set the place and do not open pins, clusters or village popups.
5. Tests: `placeAt` (village zone, reserve zone, outside), URL helpers (keep other params, `log` drops `report`, `doneHref` sets `report`), `affectedChoices`, `parseNewReport` (each type valid; wrong enums; missing type fields; extra fields for the wrong type; point outside; affected zone from another village; summary too long; area bounds), route 403/401/400 without a database.
6. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass.
