# PR 13: Launch (production deploy, demo data, README screenshots)

Issue #13. Plan approved by the user on 2026-12-16. Decisions (user, all five recommendations):
1. **Demo data:** keep the live data as it is: about 60 seed reports (seeded 2026-12-15) plus the simulator's steady stream. **No reseed, no database writes.**
2. **Screenshots:** four real states taken from production by Claude with Playwright at `deviceScaleFactor: 2`, resized (1600 px wide, phone 750) and saved as JPEG quality 80 (palette PNGs were 600-750 KB): desktop overview (1440×900), an open report's details, the village popup with its crop summary, and the phone layout (375×812). No faked states.
3. **README shape:** restructure the top for visitors (one-line pitch, live link, screenshots, short feature list), then the existing developer sections with the stale parts fixed. Plain prose: no badges, emoji, marketing words, middle dots or tracked caps.
4. **Deploy config:** change nothing. Document what is set and why.
5. **Domain:** keep `wildlife-reserve-dashboard.vercel.app`.

Blocker cleared: the MapTiler key now allows the production domain (browser gets `200` for `tiles.json`, checked 2026-12-16).

## What already exists (audited at 2c70f22)

- Every merge to `main` deploys to Vercel production. `vercel.json` holds the private `simulate` schedule (every 15 minutes, UTC; Vercel Hobby adds up to 15 minutes of jitter). Each run adds one report, moves up to 3 open simulated reports one step, and deletes simulated reports older than 4 days. `/api/simulate` is not publicly reachable.
- Env vars on Vercel: `NEXT_PUBLIC_MAPTILER_KEY` (Preview and Production; public by design because the browser fetches tiles, so it is restricted by domain in MapTiler), `SESSION_SECRET` (Production only, so staff sign-in does not work on preview links), `DATABASE_URL` (from the Neon integration).
- `.env.example` lists exactly `DATABASE_URL`, `NEXT_PUBLIC_MAPTILER_KEY` and `SESSION_SECRET`.
- Routes: `/`, `/sign-in`, `GET`/`POST /api/reports`, `GET /api/reports/:id`, `PATCH /api/reports/:id/status`, and the schedule-only `POST /api/simulate`.
- Scripts in `package.json`: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `staff`, `db:migrate`, `db:seed`.

### Stale bits in the current README

- "The seed's village and zone ids in `db/seed-places.ts` are provisional until the geography PR draws the real shapes." The geography PR (#20) settled this: remove the sentence, or say where the geography lives if that is useful.
- The scripts list is missing `test`, `staff`, `db:migrate` and `db:seed`.
- The Reports API section is missing `POST /api/reports` (staff log a report; check the real request body and rules in `app/api/reports/route.ts`).
- No mention of the simulator, the MapTiler key, or what `.env.example` contains.
- "Open `http://localhost:3000`" and "Node.js 22 or newer" are fine (check `package.json` engines).

## Scope

Ships: `README.md` rewritten as below, and four screenshots in `docs/screenshots/` (Claude adds them, Codex only references them).
Out: any code, config, env var, domain, schedule or database change. No restyle (#26 is last). No new dependencies.

## README outline

1. `# Wildlife reserve dashboard`, then a one-line pitch: what it is and who it is for (forest staff log reports; visitors view them on a satellite map). All place names are fictional: keep saying so.
2. **Live link:** `https://wildlife-reserve-dashboard.vercel.app`. One sentence: visitors can browse without signing in; the data changes on its own every 15 minutes because a simulator adds and advances demo reports.
3. **Screenshots:** the desktop overview full width, then the other three. Use relative paths and real alt text:
   - `docs/screenshots/overview.jpg`: desktop overview
   - `docs/screenshots/report-details.jpg`: an open report with its status timeline
   - `docs/screenshots/village-popup.jpg`: village popup with its crop damage summary
   - `docs/screenshots/phone.jpg`: phone layout
   Keep each caption short and literal. The phone shot can sit at a fixed `width` with an HTML `<img>` so it does not fill the page.
4. **Features** (short list, one line each, every item checked against the code):
   - Satellite map of the reserve edge, with village, farmland, forest-edge and corridor zones.
   - Report pins with clusters; selecting a pin or row opens the report.
   - Reports list with filters for type, severity, status, village, species and time range (check the real facet names in the panel).
   - Report details with a status timeline.
   - Village popup with a crop damage summary for the selected time range.
   - Disaster alerts: open disasters shade their zones, and a banner announces new Critical reports.
   - Live simulator that keeps the demo data moving.
   - Staff sign-in with an authenticator app code; signed-in staff log reports and change statuses, and each change records their name.
   - Works on phones and with a keyboard (skip link, visible focus).
5. Then the developer sections, kept and corrected: Requirements, Setup, Environment (the three variables from `.env.example`, one line each, what they do, where they come from; **never any value**), Scripts (all nine), Data (migrate and seed, with the warning that `--reset` deletes all reports including staff ones), Simulator (what it does, the schedule in `vercel.json`, the 4-day cleanup, that it runs only on Vercel), Reports API (add `POST`), Staff sign-in (keep the current text, which is accurate), Deployment (merges to `main` deploy to production; the env vars and which environments have them; why `SESSION_SECRET` is Production only; the MapTiler key is restricted by domain, so a new domain must be allowed in MapTiler first), and the link to the design document plus the branch-and-PR rule.

Wording: plain, short sentences, second person or neutral. No "powerful", "seamless", "modern", "beautiful", "real-time insights" and the like. No real OSM place names.

## Prompt for `codex exec`

> Rewrite `README.md` for issue #13 of this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-13-launch.md` as the spec. Touch only `README.md`. Every command, script, route, env var name, filter and feature you mention must match the code: check `package.json`, `.env.example`, `vercel.json`, `app/`, `components/`, `lib/` and `db/` before writing it. Do not print or copy any secret value, and do not read `.env.local`. Reference the screenshots by the exact paths in the spec even though they may not exist yet. Run `npm run lint` when done. Nothing may connect to the real database.

## Files

| File | What it does |
|---|---|
| `README.md` | Rewritten per the outline above. |
| `docs/screenshots/overview.jpg`, `report-details.jpg`, `village-popup.jpg`, `phone.jpg` | Added by Claude from production. Each under about 400 KB. No secrets, no flash banner unless intended (none here). |

No other files.

## Checks

- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass (README-only change, so they should be unchanged).
- Codex review, numbered yes/no checklist: every command and claim matches the code; all links and image paths resolve; no secret values; plain wording; nothing from the Out list changed. Codex fixes, then re-reviews every fix.
- Claude views each screenshot at real size: tiles and pins drawn, no error text, no dev overlay, no banner, no key visible.
- The README renders on GitHub (PR file view): images show and links work.
- After merge: production check (deploy time vs merge time, `/` 200, `/api/reports` returns reports, POST 401 same origin and 403 foreign origin, `/api/simulate` 404, schedule active, phone screenshot with satellite imagery).
