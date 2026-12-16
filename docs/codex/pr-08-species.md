# PR 8 · Wildlife catalog: 12 tiger-reserve species

Issue #8. Plan approved by the user on 2026-12-16. Decisions (user, 2026-12-15): plain single-colour line icons as inline SVG, a species filter that works like the panel's other filters, icons in the log form, list rows and report detail only.

## Scope

Ships: one catalog (`data/species.ts`) with the 12 species' names and icons; the panel gets a "Species" filter; icons show next to the animal's name in the log form, the list rows and the report detail. Out: map pins (stay colour dots), the village popup, any restyle (#26), crop summary (#9), new ids or DB changes.

## Prompt for `codex exec`

> Build issue #8 (species catalog) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-08-species.md` as the spec. Touch only the files it lists. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, and fix anything that fails before you finish. Nothing may touch the database.

## Files

| File | What it does |
|---|---|
| `data/species.ts` (new) | The catalog. `export const SPECIES_INFO: Record<Species, { name: string }>` (or an ordered array plus a lookup) for the 12 ids in `lib/types.ts`, in `SPECIES` order. Names exactly as today: Tiger, Leopard, Asian elephant, Gaur, Sloth bear, Dhole, Sambar, Chital, Wild boar, Mugger crocodile, King cobra, Indian peafowl. Pure data: no React, no `server-only` (the server and the client both import it). |
| `data/species.test.ts` (new) | Node tests: every id in `SPECIES` has an entry and an icon, names are unique and non-empty, no extra ids. |
| `components/species/SpeciesIcon.tsx` (new) | `<SpeciesIcon species={id} />`: an inline `<svg>` per species, `viewBox="0 0 24 24"`, `width`/`height` 18 by default (a `size` prop is fine), `fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`, `aria-hidden="true"` and `focusable="false"` (the name is always shown as text next to it). Keep the path data in this folder (one file or a small `icons.tsx`). |
| `components/species/SpeciesName.tsx` (new, optional) | `<SpeciesName species={id} />`: icon + name in an inline-flex `gap-1.5` span, so the three places render it the same way. |
| `components/reports/helpers.ts` | `labels` reads the 12 species names from `data/species.ts` instead of repeating them (spread them in; the `labels` type and every other entry stay). Add `"species"` to `facets` and `options.species = SPECIES`. Keep `lowerAnimal` working. In `filterReports`, a report with no species (disaster) must not match an active species filter; check that the `?? "reserve"` fallback does not break this. |
| `components/reports/helpers.test.ts` | Add tests: species filter reads from and writes to the URL, filters rows, ignores unknown ids, disaster rows drop out when a species is chosen, counts per species. |
| `components/reports/ReportsPanel.tsx` | (1) The species facet shows like the others (it gets the same `<details>` + checkboxes); in its options show `<SpeciesIcon>` before the name. The summary text "Species" comes from the existing key-to-title code. (2) List rows: when the report has a species, show its icon before `subject(row)` (the subject text stays as is). (3) Report detail: show the icon before the heading's subject when there is a species. Nothing else in this file. |
| `components/report-form/ReportForm.tsx` | The "Animal" field. Smallest change first: keep the native `<select name="species">` (options cannot hold SVG) and show the chosen animal's `<SpeciesIcon>` next to the select once one is chosen. Radio buttons with icons are allowed only if they stay fully keyboard friendly (one tab stop, arrow keys, a visible focus ring, the same validation message and `aria` wiring as now); explain your choice in your final message. Option text comes from the catalog. |

No other files. Do not touch `lib/types.ts`, the API, the DB, seed data or map layers.

## Icon rules

- Plain line drawings of each animal's recognisable outline (side view or head), the same stroke weight everywhere, readable at 16-20 px. No fills, gradients, glows, emoji, faces with expressions, or cartoon style (design spec line 30).
- Each icon must be clearly different from the other 11 at 18 px (tiger vs leopard: e.g. stripes vs rosettes or body shape; sambar vs chital: antler shape or spots; mugger vs king cobra: legs vs hood).
- Hand-written SVG paths; no icon library, no new dependency, no external image files.
- Colour is `currentColor`, so icons follow the text colour around them.

## Checks

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass.
- No UI text changes except the new "Species" filter and its options.
- Plain UI only until #26: no pills, gradients, emoji, middle dots or tracked caps.
