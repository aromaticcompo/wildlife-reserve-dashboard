# PR 9 · Crop damage summary per village

Issue #9. Plan approved by the user on 2026-12-16. Decisions (user): the summary shows in the village popup on the map; it shows total acres, number of reports, the top 2 crops and the top 2 animals, following the panel's time range; `data/crops.ts` holds crop names only.

## Scope

Ships: one crop list (`data/crops.ts`) with display names; a crop damage summary in each village popup. Recording crop, acres and animal already works since #7 and does not change. Out: a new panel section, map changes beyond the popup, crop seasons or units, any restyle (#26), new crop ids, API or DB changes.

## Prompt for `codex exec`

> Build issue #9 (crop damage summary) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-09-crops.md` as the spec. Touch only the files it lists. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, and fix anything that fails before you finish. Nothing may touch the database.

## Files

| File | What it does |
|---|---|
| `data/crops.ts` (new) | `export type Crop = (typeof CROPS)[number]` and `export const CROP_INFO: Record<Crop, { name: string }>` for the 9 ids in `CROPS` (`lib/types.ts`), in `CROPS` order. Names exactly as today's `cropLabel()` output: Paddy, Banana, Sugarcane, Maize, Ragi, Groundnut, Sweet potato, Tomato, Beans. Pure data: no React, no `server-only`. |
| `data/crops.test.ts` (new) | Node tests: every id in `CROPS` has an entry, names unique and non-empty, no extra ids. |
| `components/crops/cropSummary.ts` (new) | `cropSummary(rows: Report[], villageId: string, hours: Filters["hours"], now: number)`. Takes the village's `crop_damage` reports inside the time range (reuse `filterReports` from `components/reports/helpers.ts`, as `villageSummary` in `components/map/layers/villagePopup.ts` does; every status counts, resolved too). Returns `{ reports: number, acres: number, crops: Crop[], animals: Species[] }`. `crops`: at most 2, ranked by total acres, then number of reports, then `CROPS` order. `animals`: at most 2, same ranking, ties in `SPECIES` order; reports without a species are skipped there but still count in `reports` and `acres`. Null `areaAcres` counts as 0. Also export `formatAcres(n)`: two decimals at most (areas are stored in hundredths), trailing zeros trimmed ("4.5", "3", "0.3", "0.04"); "acre" only when the total is exactly 1. |
| `components/crops/cropSummary.test.ts` (new) | Node tests: other villages, other types and rows outside the range are left out; acres sum; ranking and both tie-breaks; at most 2 of each; no species; zero reports; `formatAcres` (including floating sums like 0.1 + 0.2). |
| `components/crops/CropSummary.tsx` (new) | Renders the summary for the popup, plain text, same `px-3` padding as the popup's other paragraphs: a heading line "Crop damage" (`font-medium text-forest-900`), then "4.5 acres in 3 reports" (singular "1 acre", "1 report"), then "Crops: Ragi, Paddy" and "Animals: Asian elephant, Wild boar" (names from `CROP_INFO` and `labels`/`SPECIES_INFO`; leave a line out when its list is empty). With zero reports, a single line "No crop damage in this range" under the heading. No icons, tables, pills or colour. |
| `components/map/layers/VillagePopup.tsx` | Only wiring: work out `cropSummary(...)` next to the existing `villageSummary(...)` call with the same `rows`, `active`, `hours` and `now`, and render `<CropSummary>` between the "open reports" paragraph and the latest-reports list, only when the reports have loaded and not failed. The popup measures its own height (`popupHeight`): make sure placement still accounts for the taller popup. Nothing else in this file. |
| `components/reports/helpers.ts` | `cropLabel(crop)` reads the name from `CROP_INFO`, falling back to today's capitalising for an unknown string. Nothing else. |

No other files. Do not touch `lib/types.ts` (`CROPS` stays where it is: the seed and API import it), the API, the DB, seed data, the log form or other map layers.

## Checks

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass; the existing `cropLabel` and `villageSummary` tests still pass unchanged.
- No UI text changes except the new crop damage lines in the popup.
- Plain UI only until #26: no pills, gradients, emoji, middle dots or tracked caps.
