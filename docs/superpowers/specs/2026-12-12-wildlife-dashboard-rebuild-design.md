# Wildlife dashboard rebuild: design

Date: 2026-12-12 · Status: approved 2026-12-12

## Intent

Rebuild the village wildlife dashboard from scratch, mainly because the current map doesn't look like a real place. The region is imaginary, but the map has to look real enough to impress: a satellite photo with real forest, fields and rooftops. Around that map, the dashboard has to be genuinely useful. What matters most is how reports are logged and organized.

The old repo (`chinnmalabar-wildlife-dashboard`) is **not** used: no code, data files, traced rivers, images or scripts carry over. This is a new repo built from an empty folder.

## Goals

1. **A realistic satellite map.** Real satellite imagery of a real forest-edge area, with a fictional region, villages, zones and reserve drawn on top. It must stay sharp when zoomed into a village.
2. **10 villages, each split into zones.** Developed rural villages with roads, farms, houses, a school and a market, not tribal settlements. Typical zones are residential, farmland, school or market, forest edge and water.
3. **A tiger reserve** next to the villages, with a core zone, a buffer zone and a wildlife corridor.
4. **Clear report logging and organizing.** Every report has a type, place (village and zone), time, severity and status. Reports can be filtered, grouped and worked through from new to resolved.
5. **The full range of tiger-reserve wildlife, not only tigers:** tiger, leopard, Asian elephant, gaur, sloth bear, dhole, sambar, chital, wild boar, mugger crocodile, king cobra and Indian peafowl.
6. **Crop damage** as its own report type: crop, area affected and the animal responsible.
7. **Disaster alerts** for flash floods, floods, erosion and landslides, and earthquakes. Each alert lists the zones it affects, and those zones are highlighted on the map. A new high-severity alert shows a flash banner.

## Non-goals

- Real-world live data feeds (weather, seismic, forest department). All data is fictional and comes from seed data and the in-app report form.
- Public sign-up, roles or permission levels. All staff accounts can do the same things.
- The helpline, 3D terrain and multiple languages. These go on the later list.

## Anti-goals (a failure even if it works)

- A map that looks drawn, painted or AI-generated.
- UI that looks AI-generated: glows, gradients, decorative pills, glassmorphism or cartoon icons.
- UI chrome competing with the map for attention.
- Real village names placed on the real land. All place names are fictional.

## Who uses it

- **Forest department staff** (signed in) log reports from helpline calls and move them from new to resolved.
- **Visitors** (no sign-in) can view everything (the map, reports, filters and alerts) but can't change anything. This includes anyone you demo it to, such as judges or reviewers, who should be impressed in the first 10 seconds.

## Design direction

- **Mood:** "Field station" (chosen in #26, replacing the first "calm, official" look, which read like a government site). Warm and field-worn, like a ranger's logbook, and still useful at a glance. Not a startup landing page.
- **Palette:** warm paper surfaces with forest greens, plus earth accents (sand, ochre, rust): a dark forest header with an ochre rule, and earthy severity and status labels. Report types and severities need distinct colours on the map, which stay few and colour-blind safe. Alert red is kept for flash alerts, Critical reports and disaster zones. Exact values are in `styles/tokens.css`.
- **Shapes:** the map key and village popup are "field cards" (a dark top edge and a slab-serif heading on paper). Report rows carry a coloured left edge for their type. No shadows, gradients or glows.
- **Layout:** the map fills most of the screen. A narrow reports panel sits on the left, and a detail panel slides in for the selected report. Phone layout: map on top, reports below.
- **Type:** Bitter (slab serif) for headings, Inter for everything else, both self-hosted through `next/font`.

```
┌──────────────┬───────────────────────────────────────┐
│ ⚠ FLASH FLOOD · Zone K2 · 4 min ago            [view]│
├──────────────┬───────────────────────────────────────┤
│ Reports  [+] │                                       │
│ filter ▾     │        SATELLITE MAP                  │
│ ● Elephant   │   villages · zones · reserve · pins   │
│   Malegudda  │                                       │
│   Farmland 2 │                                       │
│ ● Crop · …   │                                       │
└──────────────┴───────────────────────────────────────┘
```

## Approaches considered (for the map)

- **A. Real satellite imagery with fictional overlays (picked).** MapLibre GL with satellite tiles of a real Western Ghats forest edge, plus GeoJSON overlays for the fictional villages, zones and reserve. It's realistic at every zoom. The trade-offs: the ground is a real place, and the imagery needs attribution and a free API key.
- **B. One AI-generated satellite-style image.** Fully fictional, but it blurs when zoomed and details drift. This is what disappointed last time. Rejected.
- **C. Free Sentinel-2 imagery.** Real, but at 10 m per pixel no rooftops are visible. Rejected.

You picked A, with the condition that nothing comes from the old repo.

## Decisions

### Decided by you
- Satellite realism, approach A.
- About 10 villages, each with zones, plus a tiger reserve.
- Developed rural villages, not tribal ones.
- The wildlife list, crop damage and disaster alerts, as above.
- A simple, minimal green UI where the map stands out.
- One issue and one PR per feature, structured so PRs don't conflict.
- A new repo with nothing from the old one: `wildlife-reserve-dashboard`, **private** on GitHub.
- **Live simulation:** the demo adds a realistic report or alert on its own every few minutes, so the board looks alive.
- The old repo gets its PRs and issues closed and is archived.

- **Visitors are view-only.** Only forest department staff log reports and change statuses.
- **Reports come from helpline calls** that staff log in the dashboard. The helpline itself (phone number, call handling) is out of scope: this build is the dashboard only.

### My calls (correct any of these)
- **Stack:** Next.js (App Router) with TypeScript on Vercel, which matches how you already deploy.
- **Map:** MapLibre GL JS with MapTiler Satellite tiles (free tier, key in `.env`). The location is a forest edge beside a reservoir in the Western Ghats, chosen fresh by looking at the imagery. The Kabini/Nagarhole area is the first candidate.
- **Overlays:** village, zone and reserve shapes drawn by hand over the imagery in geojson.io and saved as GeoJSON files in the repo, so they line up with real fields and rooftops.
- **Data:** Neon Postgres through the Vercel Marketplace. Seed script with about 60 realistic reports over the past 14 days.
- **Live updates:** the dashboard polls every 10 seconds. No websockets.
- **Simulator:** a Vercel Schedule calls a private route every 5 minutes. The route adds one weighted-random report: mostly sightings and crop damage, sometimes conflict, and rarely a disaster alert. It also moves a few open reports one status forward.
- **Staff sign-in (decided by you):** one account per person, no shared password. Only a handful of accounts (five or fewer), created by you. There's no public sign-up page. All write API routes check the signed-in user on the server, so hiding buttons isn't the only protection. Visitors see the same dashboard with the log button and status controls hidden. Every report and status change records which staff member made it, and the detail panel's timeline shows it. Sign-in uses an authenticator-app code (decided by you on issue #14, 2026-12-15, in place of Clerk): each staff member has their own authenticator secret stored in Postgres, signs in with their name and the 6-digit code, and gets a signed, httpOnly session cookie. There's no outside service; the only secret is `SESSION_SECRET`. Code attempts are rate-limited, and a code can't be used twice. Staff are added and removed with `npm run staff`. Write routes check the session and the staff table on the server, and the staff member's id and name are stored on each change.
- **Flash banner:** shows for any new Critical report, not only disasters. A tiger inside a village is as urgent as a flash flood.
- **Region name:** a new fictional name, not "Chinnmalabar". Village names are fictional Kannada-style names checked against real villages nearby so none collide.

## How reports are organized

| Field | Values |
|---|---|
| Type | Wildlife sighting · Human–wildlife conflict · Crop damage · Disaster alert |
| Subject | Animal from the list (wildlife or crop types), crop + animal (crop damage), hazard type (disaster) |
| Place | Village + zone, or reserve zone; a map point |
| Severity | Low · Medium · High · Critical |
| Status | New → Acknowledged → Responding → Resolved |
| Source | Ranger · Villager call · Camera trap · Alert system |
| Time | Reported at, last updated |

- **Reports panel:** filter by type, severity, status, village and time range, and group by village, zone or type. Counts appear on each filter.
- **Map:** pins coloured by type, sized by severity, and clustered when zoomed out. Selecting a pin selects the report, and the reverse works too. Disaster alerts shade their affected zones.
- **Detail panel:** all fields, a status timeline, and buttons to change status.
- **Log report:** a form that can pre-fill the place by clicking the map.

## Work breakdown: issues, PRs and merge order

Each feature owns its own folder. Shared types live only in `lib/types.ts`, which lands in PR 2 and is extended only by adding new keys. That keeps parallel PRs from touching the same files.

| # | Issue / PR | Owns | Depends on |
|---|---|---|---|
| 1 | Scaffold: Next.js, TypeScript, lint, CI, README, palette tokens | root config, `app/layout.tsx`, `styles/` | none |
| 2 | Data: Neon schema, `lib/types.ts`, reports API, seed script | `db/`, `lib/`, `app/api/reports/` | 1 |
| 3 | Satellite map: MapLibre + MapTiler, region framing | `components/map/` | 1 |
| 4 | Geography: 10 villages, zones, tiger reserve GeoJSON + map layers | `data/geo/`, `components/map/layers/geography.ts` | 3 |
| 5 | Reports panel: list, filters, grouping, detail, status changes | `components/reports/` | 2 |
| 6 | Report pins on the map, linked selection | `components/map/layers/reports.ts` | 2, 4 |
| 7 | Log a report (staff only): form with map click to place, source defaults to helpline call | `components/report-form/` | 5, 6, 14 |
| 8 | Wildlife catalog: the 12 species, icons, used in forms and filters | `data/species.ts`, `components/species/` | 2 |
| 9 | Crop damage: crop types, fields, damage summary per village | `data/crops.ts`, `components/crops/` | 2, 5 |
| 10 | Disaster alerts: hazard types, zone shading, flash banner | `components/alerts/`, `components/map/layers/alerts.ts` | 4, 5 |
| 11 | Live simulator: scheduled route that adds reports and advances statuses | `app/api/simulate/`, `lib/simulate/`, schedule config | 2, 8, 9, 10 |
| 12 | Design pass: phone layout, empty and loading states, accessibility | styles and component polish only | 5–11 |
| 13 | Launch: Vercel production, demo seed, screenshots in README | config, README | 12 |
| 14 | Staff sign-in (authenticator code, staff added by the owner): per-person accounts, write routes protected, view-only for visitors, staff name on every change | `app/sign-in/`, `lib/auth.ts` | 2 |

**Merge order:** 1 → 2 and 3 in either order → 4 and 14 → 5 and 8 in parallel → 6 → 7, 9 and 10 in parallel → 11 → 12 → 13. Status buttons in PR 5 are built behind the staff check from the start, so 14 merges before 5. Every PR goes from a branch to `main` with CI passing. Nothing is pushed straight to `main`.

## How it gets built (decided by you)

Claude plans, writes each task's prompt, reviews the diff and checks the result. Codex CLI (`codex exec`) writes the code and runs the tests and builds, one PR-sized task at a time, each on its own branch.

## Definition of done

- The map looks like a real satellite view at every zoom from the whole region down to one village. Labels and overlays sit on real fields and rooftops.
- All 10 villages, their zones and the reserve's core zone, buffer zone and corridor show on the map.
- A new report can be logged in under 30 seconds and appears on the map and in the list.
- Reports can be filtered and grouped as described, and moved through every status.
- All 12 species, crop damage and the four hazard types work end to end, and a critical alert shows the flash banner.
- It works at 375 px wide, CI passes and it's live on Vercel.

## Scope freeze

The feature list above is frozen once this doc is approved. New ideas go on the later list.

**Later list:** the helpline (phone number and call intake), 3D terrain view, multiple languages, staff roles, real weather and seismic feeds, SMS alerts. Done from this list: local database access over port 443 (#17), an opt-in WebSocket transport for postgres.js (`DATABASE_TRANSPORT=websocket`). Component tests with a DOM for the map, reports panel and village popup (#19).

## Left to the builder

The exact imagery area and zoom bounds, village names, zone shapes, the icon set, pin and cluster styling, the seed report content, the database schema details, and the component structure inside each owned folder.
