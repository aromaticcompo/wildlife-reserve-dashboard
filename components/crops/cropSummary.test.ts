import assert from "node:assert/strict";
import test from "node:test";
import type { Report } from "@/lib/types";
import { acreUnit, cropSummary, formatAcres } from "./cropSummary";

const now = Date.parse("2026-01-12T12:00:00Z");
const ago = (hours: number) => new Date(now - hours * 3600000).toISOString();

function report(overrides: Partial<Report> = {}): Report {
  return {
    id: "1", type: "crop_damage", species: "gaur", crop: "paddy", areaAcres: 1,
    hazard: null, affectedZones: [], village: "a", zone: "zone", lat: 12, lng: 76,
    severity: "high", status: "new", source: "ranger", summary: "", reportedAt: ago(1),
    updatedAt: ago(1), createdBy: null, ...overrides,
  };
}

test("includes resolved damage at the cutoff and only this village, type and range", () => {
  const rows = [
    report(), report({ status: "resolved", reportedAt: ago(24), areaAcres: 3.5, species: null }),
    report({ areaAcres: null }), report({ village: "b" }), report({ type: "conflict" }),
    report({ reportedAt: ago(25) }),
  ];
  assert.deepEqual(cropSummary(rows, "a", "24", now), {
    reports: 3, acres: 4.5, crops: ["paddy"], animals: ["gaur"],
  });
  assert.equal(cropSummary(rows, "a", "all", now).reports, 4);
});

test("ranks by acreage before count and limits both lists to two", () => {
  const rows = [report(), report(), report({ crop: "ragi", species: "wild_boar", areaAcres: 3 }),
    report({ crop: "banana", species: "tiger", areaAcres: 1.5 })];
  assert.deepEqual(cropSummary(rows, "a", "all", now), {
    reports: 4, acres: 6.5, crops: ["ragi", "paddy"], animals: ["wild_boar", "gaur"],
  });
});

test("equal acreage uses report count then canonical order for crops and animals", () => {
  const rows = [
    report({ crop: "beans", species: "wild_boar", areaAcres: 0.3 }),
    report({ crop: "banana", species: "tiger", areaAcres: 0.3 }),
    report({ crop: "ragi", areaAcres: 0.1 }), report({ crop: "ragi", areaAcres: 0.2 }),
  ];
  assert.deepEqual(cropSummary(rows, "a", "all", now), {
    reports: 4, acres: 0.9, crops: ["ragi", "banana"], animals: ["gaur", "tiger"],
  });
});

test("missing species still contributes acreage and reports", () => {
  const rows = [report({ species: null })];
  assert.deepEqual(cropSummary(rows, "a", "24", now), {
    reports: 1, acres: 1, crops: ["paddy"], animals: [],
  });
  assert.deepEqual(cropSummary(rows, "b", "24", now), {
    reports: 0, acres: 0, crops: [], animals: [],
  });
});

test("formats acres with up to two decimals and trims trailing zeros", () => {
  assert.deepEqual(
    [0.01, 0.04, 1.5, 3, 0.1 + 0.2, 1.04, 1.26, 0].map(formatAcres),
    ["0.01", "0.04", "1.5", "3", "0.3", "1.04", "1.26", "0"],
  );
});

test("uses singular only for exactly one acre, even when rounding displays 1", () => {
  assert.equal(acreUnit(1), "acre");
  assert.equal(acreUnit(0), "acres");
  assert.equal(acreUnit(1.04), "acres");
  assert.equal(formatAcres(1.001), "1");
  assert.equal(acreUnit(1.001), "acres");
});
