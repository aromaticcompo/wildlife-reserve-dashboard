# Dashboard geography

The ground comes from OpenStreetMap contributors via Overpass, extracted on
2026-12-15. The [Open Database License (ODbL) 1.0](https://www.openstreetmap.org/copyright)
covers the source data and derived geographic database. Retain attribution
and the license notice when redistributing. All names shown on the dashboard
are fictional. The zones are illustrative, not official boundaries.

The trimmed extracts keep residential ways, primary through tertiary roads,
natural water polygons with islands, and two protected areas. The places
extract retains real names for the collision test only. Never copy those
names into map properties.

## Regeneration

From the repository root, run

```sh
uv run --with shapely==2.2.0 --with pyproj==3.8.0 python data/geo/generate.py
npm test
```

The generator uses Shapely 2.1+ with GEOS 3.12+ for ordered Voronoi cells
and coverage checks. It works in UTM 43N and snaps shared boundaries together
at six decimal places in WGS84. It also embeds the three collections in the
generated section of index.ts so Next.js and the Node seed can read them
synchronously without a GeoJSON loader. Regeneration replaces manual edits.

Residential polygons within 150 m form a group. Groups are ranked by area
and chosen greedily with at least 1.5 km between centroids. The smallest
of the ten selected groups covers 18.71 ha. A shared farm-belt mask follows
concave hulls of nearby mapped features within roughly 3 km of homes.
Voronoi cells divide this land along shared borders. Detached pieces,
parks and open water beyond the 150 m shore band are excluded.

Where a village misses the parks, its forest-edge strip faces the nearest
park. All ten villages reach the reservoir shore band. The source has no
elevations, so the unused synthetic tank fallback approximates low ground
by proximity to water.

The village-facing edge is the part of the actual park boundary within
3.2 km of selected homes. Its inward buffer extends 1.2 km. The connected
corridor follows the river at the southwest crossing, about 4 km wide (about 2 km of
forest beyond each bank), and includes the water.

## Hand edits

Open a GeoJSON file in [geojson.io](https://geojson.io/), adjust vertices
and save it back to the same path. Preserve feature IDs, names and kinds.
Keep labels inside their polygons and move matching vertices on both sides
of shared edges, including the corresponding outline. To refresh only the
embedded copies after editing, run

```sh
uv run --with shapely==2.2.0 --with pyproj==3.8.0 python data/geo/generate.py --embed
npm test
```

Database seeding is a separate manual operation.
