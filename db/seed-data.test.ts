import { createHash } from "node:crypto";
import { inside, zoneById } from "../data/geo";
import assert from "node:assert/strict";
import { test } from "node:test";
import { HAZARDS, REPORT_TYPES, SEVERITIES, SOURCES, SPECIES, STATUSES } from "../lib/types";
import { SEED_COUNT, SEED_DAYS, generateSeedReports } from "./seed-data";
import { RESERVE_ZONES, SEED_VILLAGES, VILLAGE_ZONE_KINDS } from "./seed-places";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const reports = generateSeedReports(NOW);
const zoneIds = new Set([
  ...SEED_VILLAGES.flatMap((v) => VILLAGE_ZONE_KINDS.map((k) => `${v.id}-${k}`)),
  ...RESERVE_ZONES.map((z) => z.id),
]);

test("is deterministic for the same seed and time", () => {
  assert.deepEqual(generateSeedReports(NOW), reports);
  assert.notDeepEqual(generateSeedReports(NOW, 1), reports);
});

test("makes the right number of reports inside the window, oldest first", () => {
  assert.equal(SEED_COUNT, 60);
  assert.equal(SEED_DAYS, 14);
  assert.equal(reports.length, SEED_COUNT);
  for (const [i, { row }] of reports.entries()) {
    assert.ok(+row.reported_at <= NOW && +row.reported_at >= NOW - SEED_DAYS * 86_400_000);
    if (i) assert.ok(+row.reported_at >= +reports[i - 1].row.reported_at);
  }
});

test("zone IDs use the shared village suffixes and reserve names", () => {
  assert.deepEqual(VILLAGE_ZONE_KINDS, ["residential", "farmland", "school-market", "forest-edge", "water"]);
  assert.deepEqual(RESERVE_ZONES.map(({ id }) => id), ["reserve-core", "reserve-buffer", "reserve-corridor"]);
});

test("every field uses known values and places", () => {
  for (const { row } of reports) {
    assert.ok(REPORT_TYPES.includes(row.type));
    assert.ok(SEVERITIES.includes(row.severity));
    assert.ok(STATUSES.includes(row.status));
    assert.ok(SOURCES.includes(row.source));
    assert.ok(zoneIds.has(row.zone), row.zone);
    for (const z of row.affected_zones) assert.ok(zoneIds.has(z), z);
    if (row.village) assert.ok(row.zone.startsWith(`${row.village}-`));
    else assert.ok(RESERVE_ZONES.some(({ id }) => id === row.zone));
    assert.ok(row.lng >= -180 && row.lng <= 180);
    assert.ok(row.lat >= -90 && row.lat <= 90);
    assert.ok(row.summary.length > 0);
  }
});

test("type-specific fields are filled exactly when they should be", () => {
  for (const { row } of reports) {
    const animal = row.type !== "disaster";
    assert.equal(row.species !== null, animal, `${row.type} species`);
    if (row.species) assert.ok(SPECIES.includes(row.species));
    assert.equal(row.crop !== null, row.type === "crop_damage");
    assert.equal(row.area_acres !== null, row.type === "crop_damage");
    if (row.area_acres !== null) assert.ok(row.area_acres > 0);
    if (row.crop !== null) assert.ok(row.crop.length > 0);
    assert.equal(row.hazard !== null, row.type === "disaster");
    if (row.hazard) assert.ok(HAZARDS.includes(row.hazard));
    assert.equal(row.affected_zones.length > 0, row.type === "disaster");
  }
});

test("covers every report type and a live-looking mix of statuses", () => {
  for (const t of REPORT_TYPES) assert.ok(reports.some((r) => r.row.type === t), t);
  for (const status of STATUSES) assert.ok(reports.some(({ row }) => row.status === status), status);
  const resolved = reports.filter((r) => r.row.status === "resolved").length;
  const open = reports.length - resolved;
  assert.ok(open >= reports.length / 3, `only ${open} open reports`);
  for (const s of SEVERITIES) assert.ok(reports.some((r) => r.row.severity === s), s);
});

test("status history walks the workflow in order and ends at the status", () => {
  for (const { row, events } of reports) {
    assert.deepEqual(events.map((e) => e.status), STATUSES.slice(0, events.length));
    assert.equal(events.at(-1)!.status, row.status);
    assert.equal(+events[0].at, +row.reported_at);
    assert.equal(+row.updated_at, +events.at(-1)!.at);
    for (let i = 1; i < events.length; i++) assert.ok(+events[i].at >= +events[i - 1].at);
    assert.ok(+row.updated_at <= NOW);
  }
});

test("report points sample all 53 zones and disasters use the first affected zone", () => {
  const counts = new Map<string, number>();
  let disasters = 0;
  const batches = [reports, ...Array.from({ length: 40 }, (_, i) => generateSeedReports(NOW, i + 1))];
  for (const { row } of batches.flat()) {
    if (row.type === "disaster") {
      disasters++;
      assert.equal(row.zone, row.affected_zones[0]);
    }
    const zone = zoneById(row.zone);
    assert.ok(zone, row.zone);
    assert.equal(zone.properties.village, row.village);
    assert.ok(inside(zone.geometry, [row.lng, row.lat]), row.zone);
    counts.set(row.zone, (counts.get(row.zone) ?? 0) + 1);
  }
  assert.equal(zoneIds.size, 53);
  for (const id of zoneIds) assert.ok((counts.get(id) ?? 0) >= 3, id);
  assert.ok(disasters >= 3);
});

test("seed output matches the original generator byte for byte", () => {
  const json = JSON.stringify(generateSeedReports(Date.UTC(2026, 11, 12), 20261212));
  assert.equal(createHash("sha256").update(json).digest("hex"),
    "4724a2339fc0f512e090e8a5f8b9119c5c65c4aff16405d5ee820d0c9a642066");
});
