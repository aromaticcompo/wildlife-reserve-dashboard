import assert from "node:assert/strict";
import test from "node:test";
import { zones } from "@/data/geo";
import { BadRequest } from "./filters";
import { parseNewReport } from "./new-report";

const { id, village, label: [lng, lat] } = zones.features[0].properties;
const base = { lng, lat, severity: "high", source: "ranger" };
const sighting = { ...base, type: "sighting", species: "tiger" };
const damage = { ...sighting, type: "crop_damage", crop: "paddy", areaAcres: 1.236 };
const disaster = { ...base, type: "disaster", hazard: "flood", affectedZones: [id] };

test("all types parse, location and workflow come from the server", () => {
  const result = parseNewReport({ ...sighting, zone: "fake", village: null, status: "resolved", summary: "  seen " });
  assert.equal(result.zone, id);
  assert.equal(result.village, village);
  assert.equal(result.summary, "seen");
  assert.equal("status" in result, false);
  assert.deepEqual(result.affectedZones, []);
  assert.equal(parseNewReport({ ...sighting, type: "conflict" }).summary, "");
  assert.equal(parseNewReport(damage).areaAcres, 1.24);
  assert.equal(parseNewReport({ ...damage, areaAcres: 9999 }).areaAcres, 9999);
  assert.deepEqual(parseNewReport(disaster).affectedZones, [id]);
  assert.equal(parseNewReport(disaster).species, null);
});

test("rejects invalid enums, points, summary and unrelated fields", () => {
  for (const field of ["type", "severity", "source", "species"])
    assert.throws(() => parseNewReport({ ...sighting, [field]: "invalid" }), BadRequest);
  for (const patch of [{ lng: 0, lat: 0 }, { lat: Infinity }, { lng: "1" }, { summary: null },
    { summary: "x".repeat(501) }, { crop: "beans" }, { areaAcres: 1 }, { hazard: "flood" },
    { affectedZones: [] }, { species: null }])
    assert.throws(() => parseNewReport({ ...sighting, ...patch }), BadRequest);
});

test("crop damage rounds decimal acres to the nearest hundredth", () => {
  for (const [areaAcres, expected] of [[10.075, 10.08], [1.005, 1.01], [0.1 + 0.2, 0.3], [0.005, 0.01]])
    assert.equal(parseNewReport({ ...damage, areaAcres }).areaAcres, expected);
});

test("crop damage requires animal, crop and a positive bounded area", () => {
  for (const areaAcres of [undefined, null, "1", NaN, 0, -1, 0.001, 9999.01])
    assert.throws(() => parseNewReport({ ...damage, areaAcres }), BadRequest);
  for (const patch of [{ species: null }, { crop: null }, { crop: "unknown" }])
    assert.throws(() => parseNewReport({ ...damage, ...patch }), BadRequest);
});

test("disasters require a hazard and unique local zones, and exclude animals", () => {
  const other = zones.features.find(f => f.properties.village !== village)!.properties.id;
  for (const affectedZones of [undefined, [], [id, id], [other], [id, "unknown"], id])
    assert.throws(() => parseNewReport({ ...disaster, affectedZones }), BadRequest);
  for (const patch of [{ hazard: null }, { hazard: "unknown" }, { species: "tiger" }])
    assert.throws(() => parseNewReport({ ...disaster, ...patch }), BadRequest);
});
