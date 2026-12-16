import assert from "node:assert/strict";
import { test } from "node:test";
import { makeReport, mulberry32 } from "../../db/seed-data";
import { CROPS, STATUSES } from "../types";
import { nextStatus, pickMoves, simulatedReport } from "./pick";

const now = Date.UTC(2026, 11, 12);

test("simulated reports validate and zero age preserves the exact time", () => {
  const rand = mulberry32(1);
  const ageRand = mulberry32(2);
  for (let i = 0; i < 2000; i++) {
    const report = simulatedReport(now, rand);
    if (report.type === "crop_damage") assert.ok(report.crop && CROPS.includes(report.crop));
    assert.equal(makeReport(now, ageRand, { maxAgeDays: 0 }).reported_at.getTime(), now);
  }
});

test("type shares and Critical frequency stay within target ranges", () => {
  const counts = { sighting: 0, crop_damage: 0, conflict: 0, disaster: 0 };
  let critical = 0;
  const rand = mulberry32(42);
  for (let i = 0; i < 10000; i++) {
    const report = simulatedReport(now, rand);
    counts[report.type]++;
    if (report.severity === "critical") critical++;
  }
  assert.ok(Math.abs(counts.sighting - 4500) <= 200);
  assert.ok(Math.abs(counts.crop_damage - 3000) <= 200);
  assert.ok(Math.abs(counts.conflict - 1800) <= 200);
  assert.ok(Math.abs(counts.disaster - 700) <= 200);
  assert.ok(critical >= 400 && critical <= 900);
});

test("a Critical disaster can trigger the banner", () => {
  const draws = [0.99, 0, 0, 0, 0.99];
  const rest = mulberry32(3);
  assert.equal(simulatedReport(now, () => draws.shift() ?? rest()).severity, "critical");
});

test("each status advances one step until resolved", () => {
  assert.deepEqual(STATUSES.map(nextStatus), ["acknowledged", "responding", "resolved", null]);
});

test("moves sample distinct ids up to the limit", () => {
  const rand = mulberry32(4);
  const candidates = ["a", "b", "a", "c", "d"].map(id => ({ id }));
  const picks = pickMoves(candidates, rand);
  assert.equal(picks.length, 3);
  assert.equal(new Set(picks.map(p => p.id)).size, 3);
  assert.equal(pickMoves(candidates.slice(0, 2), rand).length, 2);
  assert.deepEqual(pickMoves([], rand), []);
});
