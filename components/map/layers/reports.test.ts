import assert from "node:assert/strict";
import test from "node:test";
import { SEVERITIES, type Report } from "@/lib/types";
import type { LngLat } from "../region";
import { pinFeatures, revealTarget } from "./reports";

const rows = SEVERITIES.map((severity, i): Report => ({
  id: String(i), severity, type: "sighting", lat: 12, lng: 76, species: "gaur",
  crop: null, areaAcres: null, hazard: null, affectedZones: [], village: null,
  zone: "zone", status: "new", source: "ranger", summary: "", reportedAt: "",
  updatedAt: "", createdBy: null,
}));

test("pins include a filtered selection exactly once", () => {
  const visible = rows.slice(0, 1);
  assert.deepEqual(pinFeatures(visible, rows[1]), pinFeatures(rows.slice(0, 2)));
  assert.deepEqual(pinFeatures(visible, rows[0]), pinFeatures(visible));
});

test("pins use longitude first and carry only display and selection properties", () => {
  assert.deepEqual(pinFeatures(rows), {
    type: "FeatureCollection",
    features: [5, 7, 9, 12].map((radius, i) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [76, 12] },
      properties: { id: String(i), severity: SEVERITIES[i], type: "sighting", radius },
    })),
  });
});

test("no reports gives an empty collection", () => {
  assert.deepEqual(pinFeatures([]), { type: "FeatureCollection", features: [] });
});

const center: LngLat = [76, 12];
const view = { width: 400, height: 300, x: 200, y: 150 };

test("visible pins at close zoom stay put", () => {
  assert.equal(revealTarget(center, view, 14), null);
  assert.equal(revealTarget(center, { ...view, x: 40, y: 260 }, 15), null);
});

test("off-screen and edge pins recenter without losing zoom", () => {
  for (const edge of [{ x: -1 }, { x: 361 }, { y: 39 }, { y: 301 }]) {
    assert.deepEqual(revealTarget(center, { ...view, ...edge }, 17), { center, zoom: 17 });
  }
});

test("clustered zoom reveals even a centered selection", () => {
  for (const zoom of [11, 13, 13.5]) {
    assert.deepEqual(revealTarget(center, view, zoom), { center, zoom: 14 });
  }
});
