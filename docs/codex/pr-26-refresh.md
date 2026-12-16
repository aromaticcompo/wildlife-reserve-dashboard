# PR 26: Visual refresh ("Field station")

Issue #26. Direction chosen by the user on 2026-12-16 from screenshot mockups of the live site:
1. **Direction:** Field station. Warm paper panels, a dark forest header with an ochre rule, slab-serif headings, earthy labels. Like a ranger's logbook. Replaces the spec's "calm, official, greens only".
2. **Type:** Bitter (600, 700) for headings h1 to h4, Inter stays for everything else. Both self-hosted with `next/font/google` (no font CDN at runtime).
3. **How far:** colours, type and labels **plus new shapes**: the map legend and village popup become "field cards" (dark top edge, Bitter heading, paper background), and each report row gets a coloured left edge for its type. The user approved the mockup as shown ("keep it as is").
4. **Icons:** species icons unchanged.
5. **Screenshots:** README screenshots are retaken in this PR.

Still banned: glows, gradients, decorative pills, glassmorphism, cartoon icons, emoji, middle dots, tracked caps, shadows. Alert red stays for flash alerts, Critical and disaster zones only. No layout changes beyond the ones listed.

## Tokens (`styles/tokens.css`)

Keep `forest-50` to `forest-900` and `alert` exactly as they are (the map reads them: boundary lines, label halos, pin strokes). Change or add only these:

| Token | Old | New | Used for |
|---|---|---|---|
| `page` | `#f6f7f4` | `#efe7d6` | page background, loading skeleton, select |
| `panel` | `#ffffff` | `#fbf7ee` | panels, cards, map label text, cluster numbers |
| `border` | `#d7ddd5` | `#ddcfb2` | dividers |
| `text` | `#242c26` | `#2b261c` | body text |
| `muted` | `#566259` | `#675a43` | secondary text |
| `rule` | new | `#c9b78f` | field card outline, timeline line |
| `sand-100` | new | `#efe5cc` | status label, pressed button |
| `sand-200` | new | `#e7dcc2` | Low label, group heading |
| `ochre-100` | new | `#f1e0b0` | Medium label background |
| `ochre-200` | new | `#f0dc9c` | header links and title accent |
| `ochre-600` | new | `#c08a2e` | header bottom rule |
| `ochre-900` | new | `#5a4313` | Medium label text |
| `rust-700` | new | `#8a4b16` | High label background |
| `pin-sighting` | `#e8d6a8` | `#f0dc9c` | pin, legend dot |
| `pin-conflict` | `#d9814f` | `#d9733a` | pin, legend dot, row edge |
| `pin-crop-damage` | `#c39a35` | `#c99a22` | pin, legend dot, row edge |
| `pin-disaster` | `#7d93b5` | `#6f8fbf` | pin, legend dot, row edge |
| `edge-sighting` | new | `#ddc47a` | sighting row edge (the pale pin colour vanishes on paper) |

Contrast (worked out before building; Claude re-measures after): text on panel 14.1, text on page 12.2, muted on panel 6.3, muted on page 5.5, muted on sand-100 5.4, forest-800 on sand-100 8.2, forest-700 focus ring on page 6.4, panel on forest-900 12.3 (map labels, header title), ochre-200 on forest-900 9.6, panel on rust-700 6.3, ochre-900 on ochre-100 7.1, text on sand-200 11.0, panel on alert 4.8 (Critical label), white on alert 5.1 (banner, unchanged). Pins: the closest pair under deuteranopia, protanopia or tritanopia is ΔE 13 (today 12).

## Prompt for the builder

> Build issue #26 (visual refresh) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-26-refresh.md` as the spec. Touch only the files it lists. Use the exact token values given. Do not add shadows, gradients, glows, pills, emoji, middle dots or letter-spacing. Do not change layout, behaviour, tests, the API or the DB. Make the edits; don't plan or ask.

## Files

| File | Change |
|---|---|
| `styles/tokens.css` | The token table above. Keep the existing comments; the pin comment becomes "Report pins on the map, by type. Alert red stays for flash alerts." |
| `app/layout.tsx` | Add `Bitter` from `next/font/google` (`weight: ["600", "700"]`, `subsets: ["latin"]`, `variable: "--font-bitter"`). Put both font variables on `<html>`. |
| `app/globals.css` | In the existing `@theme inline`, add `--font-display: var(--font-bitter);`. In `@layer base`, add `h1, h2, h3, h4 { font-family: var(--font-display); }`. Keep every focus rule as it is. |
| `app/page.tsx` | `<header>`: replace `border-b border-border bg-panel` with `border-b-4 border-ochre-600 bg-forest-900`. `<h1>`: `text-forest-900` becomes `text-panel`; the inner `<span>` (" reserve dashboard") also gets `text-ochre-200`. `StaffMenu`: the "Signed in as" span `text-muted` becomes `text-sand-200`; the "Sign out" button and "Staff sign-in" link `text-forest-800` become `text-ochre-200`. Reports `<h2>`: add `text-xl`. Nothing else. |
| `app/sign-in/page.tsx` | The `<main>` card: `border border-border` becomes `border border-rule border-t-4 border-t-forest-900`. |
| `components/reports/reports.module.css` | `.panel button:active` background `var(--color-sand-100)`. `.panel .row`: add `border-left: 4px solid transparent; padding-left: 12px;` (keep the other padding). Add `.row[data-type="sighting"] { border-left-color: var(--color-edge-sighting); }`, and the same for `conflict` (`--color-pin-conflict`), `crop_damage` (`--color-pin-crop-damage`) and `disaster` (`--color-pin-disaster`). `.severity` default background `var(--color-sand-200)`. Add `.severity[data-severity="medium"] { background: var(--color-ochre-100); color: var(--color-ochre-900); }`. `high` background becomes `var(--color-rust-700)` (text stays `panel`). `critical` unchanged. |
| `components/reports/ReportsPanel.tsx` | Row `<button className={styles.row}>`: add `data-type={row.type}`. Status label: `bg-forest-50` becomes `bg-sand-100`. Group heading `<h3>`: `bg-forest-50` becomes `bg-sand-200`. Timeline `<ol>`: `border-forest-300` becomes `border-rule`. Nothing else. |
| `components/map/layers/ReportPins.tsx` (Legend) | Wrapper `<div>`: `border border-border bg-panel` becomes `border border-rule border-t-4 border-t-forest-900 bg-panel`. Add, before `#report-legend`'s first child and inside it, `<h3 className="pb-1 text-sm font-bold text-forest-900 max-sm:hidden">Key</h3>`, and change `#report-legend`'s padding to `px-3 pt-2 pb-3`. The phone "Legend" button stays as it is. Nothing else in this file. |
| `components/map/layers/VillagePopup.tsx` | Popup `<div>` (the one with `w-[280px]`): `border border-border` becomes `border border-rule border-t-4 border-t-forest-900`. Title `<h3>`: `pt-2 font-semibold` becomes `pt-2.5 font-bold text-[1.05rem]`. Nothing else. |
| `docs/superpowers/specs/2026-12-12-wildlife-dashboard-rebuild-design.md` | Claude edits this (not the builder): "Design direction" becomes Field station (mood, palette, type), and #17 joins the Later list. |
| `README.md`, `docs/screenshots/*` | Claude retakes the screenshots (not the builder). |

No other files. `FlashBanner.tsx`, `CropSummary.tsx`, `ReportForm.tsx`, `PlacePicker.tsx`, `SatelliteMap.tsx`, `geography.ts` and `AlertZones.tsx` change only through the tokens.

## Checks

- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass. No test changes.
- Claude screenshots before and after at 375, 768 and 1440 (loaded, details, popup, banner, empty, error, tiles-fail, sign-in) and looks at each at real size. The after shots should match the approved mockup.
- Contrast is re-measured from computed styles: every pair in the table above, the map label colour and halo, and the banner.
- Focus: the default ring, the two-tone map ring and the skip link are unchanged and visible on the new page colour.
- Phone: map at 55vh with the first report row peeking, and no horizontal overflow at 375.
- No new motion. axe: 0 serious or critical.
- `grep` finds no `shadow`, `gradient`, `rounded-full` pill labels, `tracking-` or emoji in the diff.
