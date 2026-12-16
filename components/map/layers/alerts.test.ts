import assert from "node:assert/strict";
import test from "node:test";
import { zoneById } from "@/data/geo";
import type { Report } from "@/lib/types";
import { alertZones } from "./alerts";

const zone = "honnapura-water";
const reportedAt = "2026-01-12T12:00:00Z";
const now = Date.parse(reportedAt);
const flood: Report = {
  id: "flood", type: "disaster", species: null, crop: null, areaAcres: null,
  hazard: "flood", affectedZones: [zone], village: "honnapura", zone, lat: 12, lng: 76,
  severity: "high", status: "responding", source: "ranger", summary: "", reportedAt,
  updatedAt: reportedAt, createdBy: null,
};

test("empty input gives an empty collection", () => {
  assert.deepEqual(alertZones([], "all", now), { type: "FeatureCollection", features: [] });
});

test("only unresolved disasters in range shade zones", () => {
  const old = { ...flood, reportedAt: "2026-01-11T11:59:59Z" };
  assert.deepEqual(alertZones([old, { ...flood, status: "resolved" },
    { ...flood, type: "conflict" }], "24", now).features, []);
  assert.equal(alertZones([old], "all", now).features.length, 1);
});

test("uses village and reserve geometries and skips unknown zones", () => {
  const row = { ...flood, affectedZones: [zone, "missing", "reserve-core"] };
  const { features } = alertZones([row], "24", now);
  assert.deepEqual(features.map(f => f.properties.zone), [zone, "reserve-core"]);
  for (const feature of features) {
    assert.equal(feature.geometry, zoneById(feature.properties.zone)?.geometry);
  }
});

test("shared zones use the highest severity, then the newest report", () => {
  const quake: Report = { ...flood, id: "quake", severity: "critical", hazard: "earthquake",
    reportedAt: "2026-01-12T11:00:00Z" };
  const older = { ...quake, id: "older", reportedAt: "2026-01-12T10:00:00Z" };
  for (const rows of [[older, quake, flood], [flood, quake, older]]) {
    assert.deepEqual(alertZones(rows, "24", now).features.map(f => f.properties),
      [{ zone, reportId: "quake", hazard: "earthquake", severity: "critical" }]);
  }
});
