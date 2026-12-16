import assert from "node:assert/strict";
import test from "node:test";
import type { Report } from "@/lib/types";
import { bannerState, bannerText, moreText } from "./banner";

const reportedAt = "2026-01-12T12:00:00Z";
const flood: Report = {
  id: "flood", type: "disaster", species: null, crop: null, areaAcres: null,
  hazard: "flash_flood", affectedZones: ["honnapura-water"], village: "honnapura",
  zone: "honnapura-water", lat: 12, lng: 76, severity: "critical", status: "new",
  source: "ranger", summary: "", reportedAt, updatedAt: reportedAt, createdBy: null,
};
const conflict: Report = {
  ...flood, id: "conflict", type: "conflict", species: "tiger", hazard: null,
  affectedZones: [], reportedAt: "2026-01-12T13:00:00Z",
};

test("baseline, dismissed, resolved and non-critical reports stay hidden", () => {
  assert.equal(bannerState(new Set([flood.id]), [
    flood, conflict, { ...flood, id: "done", status: "resolved" },
    { ...flood, id: "high", severity: "high" },
  ], new Set([conflict.id])), null);
});

test("the newest critical report of any type leads the waiting list", () => {
  const older = { ...flood, id: "older", reportedAt: "2026-01-12T11:00:00Z" };
  assert.deepEqual(bannerState(new Set(), [older, conflict, flood], new Set()), {
    report: conflict, more: 2, ids: ["conflict", "flood", "older"],
  });
});

test("banner names the hazard or animal and location", () => {
  assert.equal(bannerText(flood), "Critical: Flash flood, Honnapura, water");
  assert.equal(bannerText(conflict), "Critical: Tiger, Honnapura, water");
});

test("additional report counts", () => {
  assert.deepEqual([0, 1, 2].map(moreText), ["", "and 1 more", "and 2 more"]);
});
