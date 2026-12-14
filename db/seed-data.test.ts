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
  assert.equal(reports.length, SEED_COUNT);
  for (const [i, { row }] of reports.entries()) {
    assert.ok(+row.reported_at <= NOW && +row.reported_at >= NOW - SEED_DAYS * 86_400_000);
    if (i) assert.ok(+row.reported_at >= +reports[i - 1].row.reported_at);
  }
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
    assert.equal(row.hazard !== null, row.type === "disaster");
    if (row.hazard) assert.ok(HAZARDS.includes(row.hazard));
    assert.equal(row.affected_zones.length > 0, row.type === "disaster");
  }
});

test("covers every report type and a live-looking mix of statuses", () => {
  for (const t of REPORT_TYPES) assert.ok(reports.some((r) => r.row.type === t), t);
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
