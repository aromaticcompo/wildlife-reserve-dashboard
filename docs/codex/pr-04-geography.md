# PR 4 · Geography: villages, zones and tiger reserve

Issue #4. Design: `docs/superpowers/specs/2026-12-12-wildlife-dashboard-rebuild-design.md`.

## Decision: shapes come from OpenStreetMap, not hand drawing

The spec said the shapes would be drawn by hand in geojson.io. Instead they are built from OpenStreetMap data for the region, because it lines up with the satellite imagery: OSM residential areas sit exactly on real rooftops, the reservoir outline matches the shoreline, and the Nagarahole and Bandipur park boundaries match the forest edge. Any shape can still be adjusted by hand in geojson.io afterwards. The map already credits "© OpenStreetMap contributors". Only the ground is real: every name drawn is fictional.

The PR 2 seed places were placeholders: 3 villages sat in the reservoir, 3 in the forest, and the reserve points on farmland. This PR moves them onto the real ground.

## Prompt for `codex exec`

> Build issue #4 (geography) for this Next.js 16 app. Read `AGENTS.md` first, then `docs/codex/pr-04-geography.md` as the spec. Touch only the files it lists. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`, and fix anything that fails before you finish.

## Files

| File | What it does |
|---|---|
| `data/geo/source/*.json` | Overpass (OSM) extracts for the region. Trim them to what the generator uses. Keep the ODbL note in the README. |
| `data/geo/generate.py` | One-off generator: reads `source/`, writes the three GeoJSON files. Run with `uv run --with shapely --with pyproj python data/geo/generate.py`. Deterministic. |
| `data/geo/README.md` | Where the data comes from (OSM, ODbL), how to regenerate, how to hand-edit in geojson.io, and that all names are fictional. |
| `data/geo/villages.geojson` | 10 village outlines. |
| `data/geo/zones.geojson` | 50 village zones (10 × 5). |
| `data/geo/reserve.geojson` | Reserve outline plus core, buffer and corridor. |
| `data/geo/index.ts` | Typed exports of the three collections, plus `VILLAGES` (id, name, label point) and `zoneById()`. No runtime dependencies. |
| `data/geo/geo.test.ts` | Tests (see **Done when**). |
| `components/map/layers/geography.ts` | The map layer (client, no JSX needed): `GeographyLayer` uses `useMap()`, adds sources and layers when the map is ready, removes them on unmount. |
| `components/map/style.ts` | One allowed change: add `glyphs` (MapTiler fonts, same key) so labels can render. Update the existing style test if needed. |
| `app/page.tsx` | One allowed change: render `<GeographyLayer />` as a child of `<SatelliteMap>`. |
| `db/seed-places.ts`, `db/seed-data.ts`, `db/seed-data.test.ts` | Seed places come from `data/geo`; every seeded report point falls inside its own zone (see below). |

## Geometry rules

Work in a metric projection (UTM 43N, EPSG:32643) and write WGS84 with 6 decimals. Simplify to about 5 m. Valid polygons only.

**Villages.** Merge OSM residential polygons transitively within 150 m. Keep groups inside `REGION.bounds` and outside both parks. Rank by merged residential area before simplification. Walk the list largest first, accepting a group if its centroid is at least 1.5 km from every previously chosen centroid. Stop at ten. Use a 6 ha minimum when possible and report the smallest area (18.71 ha in this extract). There is no park or water proximity requirement.

Keep the existing ids and names from `db/seed-places.ts` (Malegudda, Hosakoppa, ... Kalkunda), assigned north to south. Never write an OSM name anywhere in the output.

**Village outlines.** Tile the nearby farm belt with ten centroid Voronoi cells. Build one shared outer limit from the union of concave hulls of mapped road, residential, park and water vertices within 3 km of each settlement footprint. Clip to `REGION.maxBounds`, remove both parks and open water more than 150 m from shore, and retain each cell's connected piece containing the settlement. Use no circular cutoffs. Snap shared borders together.

**Zones** are non-empty, disjoint and cover the outline. Allocate the residential footprint first, then water, forest-edge and farmland in that order.
- `residential`: the OSM residential footprint remaining after carving out the school-market zone.
- `school-market`: the part of the footprint within 90 m of its nearest point to a tertiary or higher road.
- `water`: the 150 m band on both sides of the reservoir or river shore. Otherwise use a band around the nearest mapped tank or waterway inside the outline. If neither exists, place an illustrative tank of about 1 ha at the low edge facing the nearest water. In the absence of elevations, use proximity to water as a proxy. All ten current outlines reach the reservoir band.
- `forest-edge`: the 300 m strip along the park boundary where the outline touches a park. Otherwise take a 300 m inward strip along outline edges facing the nearest park.
- `farmland`: everything left.

**Reserve** (fictional name: leave it unnamed, labelled "Tiger reserve"):
- outline = Nagarahole ∪ Bandipur park polygons ∩ `REGION.maxBounds`;
- `reserve-buffer` = the part of the outline within 1.2 km of park edges within 3.2 km of the selected residential footprints, excluding the corridor. Merge adjoining edge segments before buffering with flat caps and mitre joins.
- `reserve-corridor` = one connected polygon following the Kabini backwaters between the parks. Intersect the mapped water and its 2 km shoreline buffer with a strip extending 2.2 km either side of the shared park boundary (simplified to 100 m). This limits the spread into side arms. Use flat caps at the two ends of the shared boundary and limit mitres to 1.05 times the buffer distance for both reserve zones. Simplify the corridor to 20 m before clipping to the reserve outline. It excludes villages and covers about 42 km² at roughly 4–4.4 km wide, reaching about 2 km into the forest beyond each bank.
- `reserve-core` = outline minus buffer minus corridor.

Feature properties: `id` (`malegudda`, `malegudda-farmland`, `reserve-core`, ...), `kind` (`village`, one of the 5 zone kinds, or `core`/`buffer`/`corridor`/`reserve`), `village` (id or null), `name` (village name, or "Core zone", "Buffer zone", "Wildlife corridor", "Tiger reserve"), and `label` (a point inside the shape, `[lng, lat]`, for labels and seeding).

## Map layer

- Colours from `styles/tokens.css` only. Thin outlines, low-opacity fills. No glows, gradients or shadows: the imagery is the focus.
- Reserve: core, buffer and corridor in forest greens (distinct but quiet). Villages: a light outline. Zones: only from about zoom 13.5, each kind its own subtle fill.
- Labels: village names from about zoom 11.5; zone kinds from about zoom 14.5; reserve zone names at all zooms. White text with a dark halo, font "Noto Sans Regular". No label collides with the controls.
- Layers sit above the imagery and below anything added later (report pins come in PR 6, alerts in PR 10): give layer ids a `geo-` prefix and export the id of the topmost one.

## Seed

`db/seed-places.ts` reads villages and zones from `data/geo` (keeping its exports' names and shapes so other code doesn't change). `db/seed-data.ts` picks each report point inside its zone polygon (rejection sampling inside the zone's bounding box, using the existing seeded random). Disaster alerts' points sit inside their first affected zone. Re-running the seed is done by hand later (it needs the database).

## Done when

1. Exactly 10 villages, 50 zones (5 per village) and the reserve's core, buffer and corridor.
2. Tests: all ids unique and match `${village}-${kind}`; zones of a village are disjoint and cover its outline (area within 1%); villages don't overlap each other or the reserve; village labels are inside `REGION.bounds`, outlines are inside `REGION.maxBounds`, connected, non-circular and share borders, and the corridor is connected; every `label` point lies inside its shape; no feature name matches any name in `data/geo/source/places.json` (case-insensitive); seeded report points all lie inside their zone.
3. On `npm run dev`, the shapes sit on the real fields, rooftops, shoreline and forest edge at region zoom and at village zoom; labels are readable; at 375 px nothing overlaps the controls.
4. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass.
