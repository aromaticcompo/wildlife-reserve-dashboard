# PR 12: Design pass (phone layout, empty and loading states, accessibility)

Issue #12. Plan approved by the user on 2026-12-16. Decisions (user, all five recommendations):
1. **Phone layout:** keep the stack (map on top, reports below, page scrolls). The map goes from `60vh` to `55vh` so the first report row shows above the fold. Opening a report on a phone scrolls the details into view.
2. **Map loading state:** plain text in a map status box: "Loading map…", then "Loading reports…", cleared when the pins are drawn. No spinner. On error, say what failed, with a Retry button where that makes sense.
3. **Empty states:** plain text with one action each: "Clear filters", or "Show all time" when the default range has none. Nothing extra on the map.
4. **Proof:** axe-core runs in Claude's scratch Playwright check (not a project dependency, not CI). Results go in the PR body.
5. **Reduced motion:** already respected. The details slide-in only runs under `prefers-reduced-motion: no-preference`, and `ReportPins` uses `jumpTo` under `reduce`. Verified by the audit (`animationName` is `none`). **No change.**

## Boundary with #26

#26 (the user's visual refresh) comes last. This PR must **not** restyle: no new palette, fonts, decoration, gradients, pills, emoji, middle dots or tracked caps. Use only the existing tokens in `styles/tokens.css` (`forest-*`, `page`, `panel`, `border`, `text`, `muted`, `alert`). Don't add colours.

## Audit (before), 2026-12-16, at efbb32b

Screenshots at 375×812, 768×1024 and 1440×900. Tab-through on phone and desktop. axe (wcag2a/aa, 21a/aa, best-practice) on loaded, details, popup, banner and sign-in at 375 and 1440: **0 violations everywhere.** Contrast by hand: map labels white on a `forest-900` halo (about 13:1), banner white on `alert` 5.1:1, `forest-700` focus ring on the page 7.3:1 **but 1.5:1 over the dark map**.

Findings, each one fixed by a row in the file table:

1. **Map shows nothing while it loads.** A dark empty box for several seconds on first load (desktop and phone). The status box is empty.
2. **The map status box covers the Legend button** when tiles fail (top-left, `left-4 right-16 top-4`). Phone screenshot: "Satellite imagery is unavailable…" sits over "Legend".
3. **Pins failing to load is silent on the map.** With `/api/reports` returning 500, the map just has no pins. Only the list (below the fold on phones) says so.
4. **Reports summary says "7 days" on its own** while the list is loading and after it fails. It reads like a broken sentence.
5. **The default range with no reports offers no way out**: "No reports in this time range" has no action.
6. **List row buttons read the whole row as one run-on name**: "TigerKalkunda, farmlandHighNew17 min ago" (known since #28).
7. **Keyboard users must pass 15 or more map stops** (map, zoom, 2 attribution links, 10 village labels) before reaching the reports. On desktop the reports are visually first (left) but come last in the tab order.
8. **Focus rings are inconsistent and some are weak:**
   - The header "Staff sign-in" link, the sign-in "Sign in" button, the map canvas and the attribution links use the browser's thin default outline.
   - The MapLibre zoom buttons use a blue glow (`box-shadow rgb(0,150,255)`), which is off-palette.
   - The Legend button's `forest-900` ring sits over the satellite, where dark green is about 1.5:1.
9. **Phone map is `60vh`**: the first report row is cut off at the bottom of the screen at 375×812.
10. **On a phone, opening a report leaves the screen on the map.** The details start near the bottom edge, and only "Back to reports" and the title show.

Checked and fine (no change): the sign-in inputs have a 2 px `forest-700` focus ring; the report form, status buttons and filters inherit `.panel :focus-visible`; the village label buttons have a white 2 px ring on a dark box; no horizontal overflow at 375; the banner buttons have a white focus ring on red; the popup's Critical text (`alert` on white) is 5.1:1.

## Scope

Ships: the map status messages, the pins failure message with Retry, the summary text, the "Show all time" action, short row names, a skip link, consistent focus rings, the 55vh phone map, and scrolling the details into view on phones.
Out: any new colour, font or decoration (#26). A shared `/api/reports` poll (later). Alert zone failure messages (the zones are secondary; leave them silent). New features, API, DB or data changes. Component test infrastructure (#19, needs jsdom).

## Prompt for `codex exec`

> Build issue #12 (design pass) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-12-design.md` as the spec. Touch only the files it lists. This is a polish pass: do not add colours, fonts or decoration, and use only the existing tokens in `styles/tokens.css`. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, and fix anything that fails before you finish. Nothing may connect to the real database.

## Files

| # | File | What it does |
|---|---|---|
| 1, 2 | `components/map/SatelliteMap.tsx` | Replace the top-left status `<p>` with a **message stack** at the bottom-left, above the scale bar: a `<div>` with `absolute left-3 right-3 bottom-10 z-10 flex flex-col items-start gap-2 pointer-events-none` (no `top-*`). Each message is a `<p>` with the same look as today (`border border-border bg-panel px-3 py-2 text-sm text-text`, `pointer-events-auto`, `max-w-sm`, `break-words`). Its own `<p role="status">` stays **always mounted** (so screen readers hear changes), uses `empty:hidden`, and shows: the missing-key text, else the error, else **"Loading map…"** until the map's `load` event (while `map` is null and there's no error). Export a context, `MapMessages`, holding the stack element (`HTMLDivElement \| null`, via a state callback ref), and a `MapMessage({ children })` helper that portals a `<p>` (same classes, `role="status"`) into it, or renders nothing if there's no stack. Wrap the children in `MapMessages` too. Keep everything else (error logic, controls, cleanup) unchanged. |
| 1, 3 | `components/map/layers/ReportPins.tsx` | In `Pins`, use `failed` from the existing `useReports` call (already returns it; add it to the destructure). Render one `MapMessage`: **"Loading reports…"** until the first snapshot has been drawn into `report-pins`; **"Report pins could not load."** plus a `<button type="button">Retry</button>` (calls `retry`; `font-semibold text-forest-800 underline min-h-11`) when `failed` and there's no snapshot; nothing once pins are drawn. If a later poll fails while older pins are shown, show nothing (the list already reports it). The `MapMessage` `<p>` must be mounted from the start with its text changing, not mounted with the text already in it: render the `<p>` always and change only its children. Do not change pin drawing, selection, clusters or `move()`. |
| 8 | `components/map/layers/ReportPins.tsx` (Legend) | Legend button focus: replace `focus-visible:outline-forest-900` with the map focus ring from row 8 in `app/globals.css` (add class `map-focus`, remove its own outline classes). |
| 4 | `components/reports/ReportsPanel.tsx` | The summary `<span role="status">` shows `reportSummary(...)` when `matches` exists, else **empty** (not `ranges[filters.hours]`). Keep the element mounted. |
| 5 | `components/reports/ReportsPanel.tsx` | Empty states: when `matches.length === 0` and `!active` (default 7 days, no facets), show "No reports in the last 7 days" and a **"Show all time"** button that calls `update({ key: "hours", value: "all" })`. When `active`, keep "No reports match these filters" + "Clear filters". If `hours === "all"` with no facets and still nothing, show "No reports yet" with no button. Check `applyFilterChange` already accepts `{ key: "hours", value: "all" }`; if not, use the same call the time-range `<select>` uses. |
| 6 | `components/reports/ReportsPanel.tsx` | Each row `<button>` gets `aria-label={rowLabel(row, snapshot.now)}`. |
| 6 | `components/reports/helpers.ts` | Add `export function rowLabel(row: Report, now: number): string` returning `[subject(row), place(row.zone), labels[row.severity], labels[row.status], relativeTime(row.reportedAt, now)].join(", ")`, e.g. "Wild boar, Chikkamatti, forest edge, Critical, New, 1 day ago". |
| 6 | `components/reports/helpers.test.ts` | Add a test for `rowLabel`: one species report and one crop damage report, exact strings, comma-separated, no run-on text. |
| 10 | `components/reports/ReportsPanel.tsx` (Detail) | On mount, focus "Back to reports" with `{ preventScroll: true }`. Then, **only when** `window.matchMedia("(max-width: 47.99rem)").matches`, call `section.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" })`, where `reduced` comes from `matchMedia("(prefers-reduced-motion: reduce)")`. On desktop, keep the current behaviour (no scroll). Use a ref on the `<section>`. |
| 7 | `app/page.tsx` | Add a skip link as the **first child of `<header>`**: `<a href="#reports-heading" className="skip-link">Skip to reports</a>`. `#reports-heading` already has `tabIndex={-1}`, so it takes focus. |
| 9 | `app/page.tsx` | Phone map height: `h-[60vh]` becomes `h-[55vh]` on `<main>`. Nothing else in the layout. |
| 7, 8 | `app/globals.css` | Add, after the imports, inside `@layer base` where it fits Tailwind 4:<br>(a) `:focus-visible { outline: 2px solid var(--color-forest-700); outline-offset: 2px; }` as the page default.<br>(b) `.skip-link`: visually hidden (`position:absolute; left:-9999px`) until `:focus`, then `position:absolute; left:12px; top:12px; z-index:50; background: var(--color-panel); color: var(--color-forest-800); font-weight:600; text-decoration: underline; padding: 8px 12px; border:1px solid var(--color-border)`.<br>(c) A **two-tone map focus ring** for anything over the satellite, where one colour can't contrast with both light and dark imagery: `.map-focus:focus-visible, .maplibregl-ctrl button:focus-visible, .maplibregl-canvas:focus-visible { outline: 2px solid var(--color-panel); outline-offset: 0; box-shadow: 0 0 0 4px var(--color-forest-900); }` (a solid ring, not a blur). For the canvas use `outline-offset: -4px` and `box-shadow: inset 0 0 0 2px var(--color-forest-900)` so the ring stays inside the map. The zoom buttons' MapLibre blue glow must be gone (`.maplibregl-ctrl button:focus { box-shadow: none }` first, then the ring above for `:focus-visible`). Match MapLibre's selector specificity; check the computed style in the build output, not just the source.<br>(d) The attribution links (`.maplibregl-ctrl-attrib a:focus-visible`) get rule (a) (the attribution box is light). |
| — | `components/reports/reports.module.css` | No change expected. `.panel :focus-visible` (offset −2px) stays for the panel. Only touch it if (a) above breaks it; then make the panel rule win. |

No other files. Don't touch `components/map/layers/VillagePopup.tsx` (village label and popup focus already pass), `FlashBanner.tsx`, the form, the API, the DB, `styles/tokens.css` or `package.json`.

## Checks

- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` all pass. Existing tests pass unchanged; the `rowLabel` test is new.
- Claude re-runs the scratch audit (`audit12.mjs`) and compares before and after at 375, 768 and 1440:
  - First load with reports and tiles delayed: the map shows "Loading map…", then "Loading reports…"; neither covers the Legend.
  - `/api/reports` 500: the map shows "Report pins could not load." with Retry; Retry refetches (route switched back to live, then pins appear and the message clears).
  - Tiles 503 or 403: the message sits at the bottom-left and the Legend button is fully visible.
  - Summary is never a bare "7 days".
  - Empty: "Show all time" sets `?hours=all`.
  - Each row's accessible name is the short comma-separated label (checked with `page.getByRole("button", { name: rowLabel })`).
  - The first Tab stop is "Skip to reports"; Enter moves focus to the Reports heading; the next Tab reaches "Show filters".
  - Every focus stop has a visible ring: the computed outline is not `auto 1px`, no blue box-shadow, and the canvas, zoom buttons and Legend use the two-tone ring.
  - Phone `main` height is 55% of the viewport (446 px at 812) and the first row's top is above the fold.
  - Phone: opening a report scrolls so the details' top is within the viewport.
  - axe: no serious or critical violations anywhere (0 at baseline).
  - Reduced motion: unchanged (`animationName` `none`).
- Plain UI only until #26.
