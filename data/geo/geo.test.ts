import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contains, REGION } from "../../components/map/region";
import { VILLAGE_ZONE_KINDS } from "../../db/seed-places";
import { inside, polygons, reserve, villages, zones, zoneById, type Collection } from "./index";
import places from "./source/places.json";

type Area = Collection["features"][number];
const all = [...villages.features, ...zones.features, ...reserve.features];

test("published files match the collections used by the app and seed", () => {
  for (const [key, data] of Object.entries({ villages, zones, reserve })) {
    assert.deepEqual(data, JSON.parse(readFileSync(`data/geo/${key}.geojson`, "utf8")));
  }
});

test("unique IDs, fictional names, interior labels and regional bounds", () => {
  const names = new Set(places.elements.map(e => e.tags.name.toLowerCase()));
  assert.equal(villages.features.length, 10);
  assert.equal(zones.features.length, 50);
  assert.deepEqual(reserve.features.map(f => f.properties.kind), ["reserve", "core", "buffer", "corridor"]);
  assert.equal(new Set(all.map(f => f.properties.id)).size, all.length);
  for (const { properties: { id, village, kind, name, label }, geometry } of all) {
    assert.ok(!names.has(name.toLowerCase()), id);
    assert.ok(inside(geometry, label), id);
    const base = village ?? "reserve";
    assert.equal(id, kind === "village" || kind === "reserve" ? base : `${base}-${kind}`);
    for (const ring of polygons(geometry).flat()) {
      assert.deepEqual(ring[0], ring.at(-1));
      for (const [x, y] of ring) {
        assert.ok(contains(REGION.maxBounds, [x, y]), id);
      }
    }
  }
});

// Compare horizontal slices between sweep events. Ring
// crossings alternate between entering and exiting, including around holes.
function spans(feature: Area, y: number) {
  return polygons(feature.geometry).flatMap(rings => {
    const xs: number[] = [];
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
        if ((y1 > y) !== (y2 > y)) xs.push(x1 + (x2 - x1) * (y - y1) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    return xs.flatMap((x, i) => i % 2 ? [[xs[i - 1], x]] : []);
  });
}

function sweepLatitudes(shapes: Area[]) {
  const ys = new Set<number>();
  const edges = shapes.map(f => polygons(f.geometry).flat().flatMap(ring =>
    ring.slice(1).map(([u, v], i) => {
      const [x, y] = ring[i];
      ys.add(y);
      return { x, y, dx: u - x, dy: v - y };
    })));

  // Endpoints and collinear overlaps already contribute their vertex latitudes.
  for (const [i, group] of edges.entries()) {
    for (const other of edges.slice(i + 1)) {
      for (const a of group) {
        for (const b of other) {
          const low = Math.max(Math.min(a.y, a.y + a.dy), Math.min(b.y, b.y + b.dy));
          const high = Math.min(Math.max(a.y, a.y + a.dy), Math.max(b.y, b.y + b.dy));
          if (low >= high) continue;
          const det = a.dx * b.dy - a.dy * b.dx;
          if (!det) continue;
          const x = b.x - a.x, y = b.y - a.y;
          const t = (x * b.dy - y * b.dx) / det;
          const crossing = a.y + t * a.dy;
          if (crossing > low && crossing < high) ys.add(crossing);
        }
      }
    }
  }
  return [...ys].sort((a, b) => a - b);
}

function width(slices: number[][]) {
  return slices.reduce((sum, [left, right]) => sum + right - left, 0);
}

function disjoint(parts: Area[], outline?: Area) {
  const ys = sweepLatitudes(outline ? [...parts, outline] : parts);
  let area = 0, mismatch = 0;
  for (let i = 1; i < ys.length; i++) {
    // Between events edge order is fixed, so midpoint width integrates exactly.
    const height = ys[i] - ys[i - 1];
    const y = (ys[i - 1] + ys[i]) / 2;
    const slices = parts.flatMap(f => spans(f, y)).sort((a, b) => a[0] - b[0]);
    for (let j = 1; j < slices.length; j++) {
      assert.ok(slices[j][0] >= slices[j - 1][1] - 1e-10, `overlap at ${y}`);
    }
    if (outline) {
      const expected = spans(outline, y);
      let shared = 0;
      for (const [left, right] of expected) {
        for (const [start, end] of slices) {
          shared += Math.max(0, Math.min(right, end) - Math.max(left, start));
        }
      }
      area += width(expected) * height;
      // Symmetric difference counts gaps and spillover without cancellation.
      mismatch += (width(expected) + width(slices) - 2 * shared) * height;
    }
  }
  if (outline) assert.ok(area > 0 && mismatch <= area * 0.01, outline.properties.id);
}

test("crossing strips overlap below the only vertex-interval midpoint", () => {
  function strip(bottom: number, top: number): Area {
    return {
      ...villages.features[0],
      geometry: { type: "Polygon", coordinates: [[
        [bottom, 0], [bottom + 1, 0], [top + 1, 10], [top, 10], [bottom, 0],
      ]] },
    };
  }
  assert.throws(() => disjoint([strip(0, 10), strip(4, -6)]), /overlap/);
});

test("villages and reserve are disjoint and each is fully partitioned", () => {
  const [outline, ...parts] = reserve.features;
  disjoint([...villages.features, outline]);
  disjoint(parts, outline);
  for (const village of villages.features) {
    const parts = VILLAGE_ZONE_KINDS.map(kind => {
      const part = zoneById(`${village.properties.id}-${kind}`);
      assert.ok(part);
      return part;
    });
    disjoint(parts, village);
  }
});

test("villages have connected, non-circular outlines and shared borders", () => {
  const edges = new Map<string, string>();
  const neighbours = new Set<string>();
  for (const { geometry, properties: { id, label } } of villages.features) {
    assert.ok(contains(REGION.bounds, label));
    assert.equal(geometry.type, "Polygon");
    const ring = geometry.coordinates[0];
    const scale = Math.cos(label[1] * Math.PI / 180);
    let twiceArea = 0, perimeter = 0;
    for (let i = 1; i < ring.length; i++) {
      const [x, y] = ring[i - 1], [u, v] = ring[i];
      twiceArea += ((x - label[0]) * (v - label[1]) - (u - label[0]) * (y - label[1])) * scale;
      perimeter += Math.hypot((u - x) * scale, v - y);
      const key = [ring[i - 1].join(), ring[i].join()].sort().join("/");
      const other = edges.get(key);
      if (other && other !== id) neighbours.add(other).add(id);
      edges.set(key, id);
    }
    // Isoperimetric quotient is 1 for a disk. Ignore holes in this check.
    assert.ok(2 * Math.PI * Math.abs(twiceArea) / perimeter ** 2 < 0.9, id);
  }
  assert.equal(neighbours.size, villages.features.length);
});

test("the wildlife corridor is one connected polygon", () => {
  assert.equal(zoneById("reserve-corridor")?.geometry.type, "Polygon");
});

test("the corridor contains river water along the bends between the parks", () => {
  const corridor = zoneById("reserve-corridor");
  assert.ok(corridor);
  // Interior samples from successive cross-sections of water.json relation 5867868.
  for (const [x, y] of [
    [76.215326, 11.882], [76.206032, 11.890], [76.205513, 11.895],
    [76.209212, 11.900], [76.212829, 11.905], [76.208554, 11.910],
  ]) {
    assert.ok(inside(corridor.geometry, [x, y]), `missing river water at ${x}, ${y}`);
  }
});
