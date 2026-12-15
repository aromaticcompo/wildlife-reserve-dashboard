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

// Compare horizontal slices between successive vertex latitudes. Ring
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

function disjoint(parts: Area[], outline?: Area) {
  const shapes = outline ? [...parts, outline] : parts;
  const ys = [...new Set(shapes.flatMap(f => polygons(f.geometry).flat(2).map(p => p[1])))].sort((a,b) => a-b);
  for (let i = 1; i < ys.length; i++) {
    const y = (ys[i - 1] + ys[i]) / 2;
    const slices = parts.flatMap(f => spans(f, y)).sort((a, b) => a[0] - b[0]);
    const merged: number[][] = [];
    for (const [start, end] of slices) {
      const last = merged.at(-1);
      assert.ok(!last || start >= last[1] - 1e-10, `overlap at ${y}`);
      if (last && start <= last[1] + 1e-10) last[1] = end;
      else merged.push([start, end]);
    }
    if (outline) {
      const expected = spans(outline, y).sort((a, b) => a[0] - b[0]);
      assert.equal(merged.length, expected.length);
      merged.flat().forEach((x, j) => assert.ok(Math.abs(x - expected.flat()[j]) < 1e-10));
    }
  }
}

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
