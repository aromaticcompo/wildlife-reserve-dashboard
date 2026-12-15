"""Regenerate the dashboard geography from trimmed Overpass JSON.

uv run --with shapely==2.2.0 --with pyproj==3.8.0 python data/geo/generate.py
Append --embed to validate and embed hand-edited collections.
"""
from itertools import combinations
import json
from pathlib import Path
import sys

import shapely as s
from pyproj import Transformer
from shapely.ops import nearest_points, polylabel
from math import hypot

ROOT = Path(__file__).parent
project = Transformer.from_crs(4326, 32643, always_xy=True).transform
inverse = Transformer.from_crs(32643, 4326, always_xy=True).transform


def elements(file):
    return json.loads((ROOT / "source" / f"{file}.json").read_text())["elements"]


def line(way):
    return s.LineString([project(p["lon"], p["lat"]) for p in way["geometry"]])


def area(element):
    if "geometry" in element:
        return s.Polygon(line(element))
    return s.build_area(s.MultiLineString([line(m) for m in element["members"]]))


parks = [area(e) for e in elements("protected") if e["id"] in (159049291, 12154449)]
forest = s.union_all(parks).simplify(5)
water = s.union_all([area(e) for e in elements("water")]).simplify(5)
bounds = s.transform(s.box(76.18, 11.87, 76.36, 12.04).segmentize(.005), project, interleaved=False)
homes = [area(e) for e in elements("landuse") if e["tags"]["landuse"] == "residential"]
clusters = []
while homes:
    group = homes.pop()
    while (near := [h for h in homes if h.distance(group) <= 150]):
        group = s.union_all([group, *near])
        homes = [h for h in homes if h not in near]
    if bounds.contains(group) and group.disjoint(forest):
        clusters.append(group)
clusters.sort(key=lambda g: -g.area)

selected = []
for group in clusters:
    if all(group.centroid.distance(h.centroid) >= 1500 for h in selected):
        selected.append(group)
        if len(selected) == 10:
            break
assert len(selected) == 10 and min(g.area for g in selected) >= 60000
selected.sort(key=lambda g: -g.centroid.y)
names = ["Malegudda", "Hosakoppa", "Kerehalli", "Siddanur", "Bilikere",
         "Chikkamatti", "Tavarekatte", "Nagavalli", "Honnapura", "Kalkunda"]
roads = [(e["tags"]["highway"], line(e)) for e in elements("roads")]


def polygons(g):
    return s.union_all([p for p in s.get_parts(s.get_parts(g)) if p.geom_type == "Polygon"])


def feature(g, kind, name, village=None, anchor=None):
    identifier = village or "reserve"
    if kind not in ("village", "reserve"):
        identifier += "-" + kind
    if anchor is None:
        visible = polygons(g & bounds)
        anchor = max(s.get_parts(visible if visible.area else g), key=lambda p: p.area)
    pt = polylabel(max(s.get_parts(anchor), key=lambda p: p.area), tolerance=1)
    label = [round(x, 6) for x in inverse(pt.x, pt.y)]
    return dict(type="Feature", geometry=g,
                properties=dict(id=identifier, kind=kind, name=name, village=village, label=label))


extent = s.transform(s.box(76.08, 11.79, 76.46, 12.12).segmentize(.005), project, interleaved=False)

# Use mapped features to limit the outer fringe. One shared mask keeps
# neighbouring cells on the same Voronoi edges all the way to the fringe.
def outlines(groups):
    sites = s.MultiPoint([g.centroid for g in groups])
    cells = s.voronoi_polygons(sites, extend_to=extent, ordered=True)
    landmarks = [*clusters, forest.boundary, water.boundary, *[r for _, r in roads]]
    vertices = s.points(s.get_coordinates(landmarks))
    fringes = [s.concave_hull(s.MultiPoint(vertices[s.dwithin(vertices, g, 3000)]), ratio=0.45)
               for g in groups]
    fringe = s.union_all(fringes)
    belt = (fringe & extent) - forest - water.buffer(-150).simplify(5)
    for cell, home in zip(cells.geoms, groups):
        pieces = s.get_parts(polygons(cell & belt))
        yield max(pieces, key=lambda p: (p & home).area)


def forest_strip(outline):
    if outline.distance(forest) < 0.01:
        return outline & forest.buffer(300).simplify(5)
    # Select outward-facing segments on the park side of the cell.
    origin, park = nearest_points(outline.centroid, forest)
    dx, dy = park.x - origin.x, park.y - origin.y
    ring = s.orient_polygons(outline).exterior.segmentize(100)
    segments = []
    for (x, y), (u, v) in zip(ring.coords, ring.coords[1:]):
        if (x - origin.x) * dx + (y - origin.y) * dy > 0 and (
            (v - y) * dx - (u - x) * dy > 0.5 * hypot(dx, dy) * hypot(u - x, v - y)
        ):
            segments.append([(x, y), (u, v)])
    return outline & s.MultiLineString(segments).buffer(300).simplify(5)


reservoir = max(water.geoms, key=lambda p: p.area)
shore = reservoir.boundary.buffer(150).simplify(5)
tanks = [p for p in water.geoms if p != reservoir]


def water_zone(rest, home):
    if (rest & shore).area:
        return rest & shore
    local = [p for p in tanks if (p & rest).area]
    if local:
        return rest & min(local, key=home.distance).buffer(150).simplify(5)
    # No elevation data in the extract. Use proximity to mapped water
    # as a low-ground proxy and fit an illustrative tank inside the edge.
    site = nearest_points(rest.buffer(-80), water)[0]
    return s.Polygon([(site.x + x, site.y + y) for x, y in
                      [(-65, -18), (-26, -50), (49, -39), (70, 8),
                       (25, 49), (-40, 38)]])


villages, zones = [], []
for name, group, outline in zip(names, selected, outlines(selected)):
    village = name.lower()
    lng, lat = inverse(*group.centroid.coords[0])
    print(f"{name} {lng:.6f} {lat:.6f} {group.area / 10000:.2f} ha")
    home = group.simplify(5)
    assert (home - outline).area < 1
    villages.append(feature(outline, "village", name, village, home))
    _, road = min(roads, key=lambda r: (home.distance(r[1]), r[0]))
    school = home & nearest_points(home, road)[0].buffer(90).simplify(4)
    rest = outline - home
    wet = water_zone(rest, home)
    edge = forest_strip(outline)
    for kind, part in [("residential", home - school), ("school-market", school),
                       ("water", wet), ("forest-edge", (rest - wet) & edge),
                       ("farmland", rest - wet - edge)]:
        assert part.area > 0, (village, kind)
        zones.append(feature(polygons(part), kind, name, village))

reserve = forest & extent
# The shared park boundary follows the channel between the two points
# where it meets the outer park edge. Limit the reach there and keep
# distant reservoir arms from widening the strip at bends.
channel = s.line_merge(parks[0].boundary & parks[1].boundary)
corners = dict(cap_style="flat", join_style="mitre", mitre_limit=1.05)
reach = channel.simplify(100).buffer(2200, **corners)
banks = reservoir.buffer(2000, **corners)
corridor = reserve & (reach & banks).simplify(20)
assert corridor.geom_type == "Polygon" and (corridor & reservoir).area > 0
print(f"Corridor {corridor.area / 1e6:.3f} km²")
facing = forest.boundary & s.union_all([g.buffer(3200) for g in selected])
buffer = (reserve & s.line_merge(facing).buffer(1200, **corners).simplify(5)) - corridor
# Separate the two broad forest labels at region zoom. Keep the crossing
# label on the eastern bank, clear of the left edge on narrow screens.
reserve_anchor = reserve & s.Point(project(76.214, 11.948)).buffer(800)
east_bank = corridor & s.Point(project(76.219, 11.871)).buffer(600)
reserves = [feature(reserve, "reserve", "Tiger reserve", anchor=reserve_anchor),
            feature(polygons(reserve - buffer - corridor), "core", "Core zone"),
            feature(polygons(buffer), "buffer", "Buffer zone"),
            feature(polygons(corridor), "corridor", "Wildlife corridor", anchor=east_bank)]

# Node all shared edges together on the output grid. Otherwise a rounded
# T-junction can cut a sliver out of its neighbour.
parts = zones + reserves[1:]
originals = [f["geometry"] for f in parts]
lines = [s.transform(g.boundary, inverse, interleaved=False) for g in originals]
network = s.union_all(lines, grid_size=1e-6)
faces = [[] for _ in parts]
tree = s.STRtree(originals)
for face in s.polygonize(s.get_parts(network)).geoms:
    sample = s.transform(face.representative_point(), project, interleaved=False)
    for index in tree.query(sample, predicate="within"):
        faces[index].append(face)
        break
for part, pieces in zip(parts, faces):
    part["geometry"] = s.coverage_union_all(pieces)
assert s.coverage_is_valid([p["geometry"] for p in parts])
for outline in villages + reserves[:1]:
    outline["geometry"] = s.coverage_union_all([
        p["geometry"] for p in parts if p["properties"]["village"] == outline["properties"]["village"]
    ])
for f in villages + zones + reserves:
    g = f["geometry"]
    assert g.is_valid and g.contains(s.Point(f["properties"]["label"])), f["properties"]["id"]
    f["geometry"] = json.loads(s.to_geojson(g), parse_float=lambda x: round(float(x), 6))


def check_disjoint(shapes):
    for (a, first), (b, second) in combinations(shapes.items(), 2):
        if s.relate_pattern(first, second, "T********"):
            raise ValueError(f"{a} overlaps {b}")


def validate(collections, generated):
    outlines = {}
    groups = {}
    for key, originals in generated.items():
        expected = {f["properties"]["id"]: f["properties"] for f in originals}
        for feature in collections[key]["features"]:
            props = feature["properties"]
            fid = props["id"]
            original = expected.pop(fid, None)
            if not original or any(props.get(k) != original[k] for k in ("kind", "village")):
                raise ValueError(f"{fid}: unexpected or duplicate feature in {key}")
            try:
                geometry = feature["geometry"]
                # Shapely unwraps a nested Feature, so check the raw type first.
                if not isinstance(geometry, dict) or geometry.get("type") not in ("Polygon", "MultiPolygon") \
                        or not isinstance(geometry.get("coordinates"), list):
                    raise ValueError("geometry must be a Polygon or MultiPolygon object")
                shape = s.from_geojson(json.dumps(geometry))
                if not isinstance(shape, (s.Polygon, s.MultiPolygon)) or shape.is_empty or not shape.is_valid:
                    raise ValueError(f"invalid polygon ({s.is_valid_reason(shape)})")
                if not shape.contains(s.Point(props["label"])):
                    raise ValueError("label outside polygon")
            except (KeyError, TypeError, ValueError, s.errors.GEOSException) as error:
                raise ValueError(f"{fid}: {error}") from error
            if props["kind"] in ("village", "reserve"):
                outlines[fid] = shape
            else:
                groups.setdefault(props["village"] or "reserve", {})[fid] = shape
        if expected:
            raise ValueError(f"{key}: missing {', '.join(expected)}")

    check_disjoint(outlines)
    for fid, outline in outlines.items():
        parts = groups[fid]
        check_disjoint(parts)
        mismatch = outline.symmetric_difference(s.union_all(list(parts.values())))
        if mismatch.area > outline.area * 0.01:
            raise ValueError(f"{fid}: coverage differs by more than 1% ({', '.join(parts)})")


# Next and Node do not share a .geojson module loader. Validate the exact
# collections being embedded before writing any files.
generated = {"villages": villages, "zones": zones, "reserve": reserves}
embed = "--embed" in sys.argv
collections = {
    key: json.loads((ROOT / f"{key}.geojson").read_text()) if embed
    else dict(type="FeatureCollection", features=features)
    for key, features in generated.items()
}
validate(collections, generated)
module = ROOT / "index.ts"
marker = "// Generated collections"
header = module.read_text().split(marker)[0]
exports = []
for key, collection in collections.items():
    data = json.dumps(collection, separators=(",", ":"))
    if not embed:
        (ROOT / f"{key}.geojson").write_text(data + "\n")
    exports.append(f"  const {key}: Collection = JSON.parse({json.dumps(data)});")
module.write_text(header + marker + " from generate.py\nfunction collections() {\n"
                  + "\n".join(exports) + "\n  return { villages, zones, reserve };\n}\n")
