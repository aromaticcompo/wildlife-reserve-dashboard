import assert from "node:assert/strict";
import test from "node:test";
import type { Report } from "@/lib/types";
import {
  applyFilterChange, rangeCounts, validReportId, coordinates, counts, cropLabel, filterReports, groupReports, labels, place, reportSummary, readFilters,
  relativeTime, rowLabel, subject, writeFilters,
} from "./helpers";

const now = Date.parse("2026-01-12T12:00:00Z");
const ago = (minutes: number) => new Date(now - minutes * 60000).toISOString();
const first: Report = {
  id: "1", type: "sighting", species: "asian_elephant", crop: null, areaAcres: null,
  hazard: null, affectedZones: [], village: "malegudda", zone: "malegudda-water",
  lat: 12, lng: 76, severity: "high", status: "new", source: "villager_call",
  summary: "", reportedAt: ago(12), updatedAt: ago(12), createdBy: null,
};
const rows: Report[] = [
  first,
  { ...first, id: "2", type: "conflict", severity: "low", reportedAt: ago(1440) },
  { ...first, id: "3", village: null, zone: "reserve-core", status: "resolved", reportedAt: ago(1441) },
  { ...first, id: "4", village: null, zone: "reserve-buffer", reportedAt: ago(20000) },
];
const read = (query: string) => readFilters(new URLSearchParams(query));

test("multiple choices are alternatives within a filter and intersect across filters", () => {
  assert.deepEqual(filterReports(rows, read("severity=high,low&status=new&village=malegudda"), now), rows.slice(0, 2));
  assert.deepEqual(filterReports(rows, read("hours=all&village=reserve"), now), rows.slice(2));
});

test("option totals ignore their own filter and respect the others", () => {
  const filters = read("hours=all&severity=high&status=new");
  assert.deepEqual([...counts(rows, filters, "severity", now)], [["high", 2], ["low", 1]]);
  assert.deepEqual([...counts(rows, filters, "status", now)], [["new", 2], ["resolved", 1]]);
  assert.deepEqual([...counts(rows, filters, "village", now)], [["malegudda", 1], ["reserve", 1]]);
  assert.deepEqual([...counts(rows, filters, "type", now)], [["sighting", 2]]);
});

test("list summaries use the selected period and singular or plural", () => {
  assert.equal(reportSummary(1, "24"), "1 report in the last 24 hours");
  assert.equal(reportSummary(30, "168"), "30 reports in the last 7 days");
  assert.equal(reportSummary(0, "720"), "0 reports in the last 30 days");
  assert.equal(reportSummary(60, "all"), "60 reports across all time");
});

test("coordinates round to five decimals with latitude first", () => {
  assert.equal(coordinates(11.922468, 76.303861), "11.92247° N, 76.30386° E");
  assert.equal(coordinates(-12, -76), "12.00000° S, 76.00000° W");
});

test("grouping preserves order and combines reserve zones", () => {
  assert.deepEqual(groupReports(rows, "none").get(""), rows);
  assert.deepEqual(groupReports(rows, "village").get("Malegudda"), rows.slice(0, 2));
  assert.deepEqual(groupReports(rows, "zone").get("Tiger reserve"), rows.slice(2));
  assert.deepEqual(groupReports(rows, "type").get("Human–wildlife conflict"), [rows[1]]);
});

test("URL filters round-trip, discard invalid choices and preserve selection", () => {
  const query = new URLSearchParams("report=123&map=on&type=bad");
  const filters = read("type=conflict&type=sighting&type=conflict&hours=all&village=unknown");
  assert.deepEqual(filters.type, ["sighting", "conflict"]);
  assert.deepEqual(filters.village, []);
  const written = writeFilters(query, filters);
  assert.deepEqual(readFilters(written), filters);
  assert.equal(writeFilters(written, read("hours=bad")).toString(), "report=123&map=on");
  assert.equal(read("").hours, "168");
});

test("row labels separate the subject, place, severity, status and time", () => {
  assert.equal(rowLabel(first, now), "Asian elephant, Malegudda, water, High, New, 12 min ago");
  assert.equal(rowLabel({
    ...first, type: "crop_damage", crop: "ragi", species: "gaur", zone: "kalkunda-farmland",
    village: "kalkunda", severity: "critical", status: "resolved", reportedAt: ago(1440),
  }, now), "Ragi, damaged by gaur, Kalkunda, farmland, Critical, Resolved, 1 day ago");
});

test("subjects and geography use human labels", () => {
  assert.deepEqual(["ragi", "maize", "sugarcane", "groundnut", "paddy"].map(cropLabel),
    ["Ragi", "Maize", "Sugarcane", "Groundnut", "Paddy"]);
  assert.equal(subject({ ...first, crop: "ragi", species: "gaur", type: "crop_damage" }), "Ragi, damaged by gaur");
  assert.equal(place("reserve-corridor"), "Tiger reserve, wildlife corridor");
  assert.equal(place("kalkunda-farmland"), "Kalkunda, farmland");
  assert.equal(subject(first), "Asian elephant");
  assert.equal(subject({ ...first, crop: "ragi", type: "crop_damage" }), "Ragi, damaged by Asian elephant");
  assert.equal(subject({ ...first, hazard: "flash_flood", type: "disaster", species: null }), "Flash flood");
  assert.equal(labels.villager_call, "Villager call");
  assert.equal(place(first.zone), "Malegudda, water");
  assert.equal(place("reserve-core"), "Tiger reserve, core zone");
});

test("relative time changes units at minute, hour and day boundaries", () => {
  assert.deepEqual([0, 12, 60, 1440, 2880].map(m => relativeTime(ago(m), now)),
    ["Just now", "12 min ago", "1 h ago", "1 day ago", "2 days ago"]);
});

test("each cutoff includes the boundary and excludes the preceding millisecond", () => {
  for (const hours of [24, 168, 720]) {
    const boundary = [1, 0, -1].map(offset => ({
      ...first, reportedAt: new Date(now - hours * 3600000 + offset).toISOString(),
    }));
    assert.deepEqual(filterReports(boundary, read("hours=" + hours), now), boundary.slice(0, 2));
  }
});

test("ranges ignore selected hours but respect other facets, and facets respect hours", () => {
  const filters = read("hours=24&severity=high&status=new");
  assert.deepEqual(rangeCounts(rows, filters, now), { 24: 1, 168: 1, 720: 2, all: 2 });
  assert.deepEqual([...counts(rows, filters, "severity", now)], [["high", 1], ["low", 1]]);
});

test("rapid changes merge with the latest search, including same-facet choices", () => {
  const one = applyFilterChange("?map=on", { key: "severity", value: "high", checked: true });
  const two = applyFilterChange(one.toString(), { key: "severity", value: "low", checked: true });
  const three = applyFilterChange(two.toString(), { key: "hours", value: "24" });
  assert.deepEqual(readFilters(three), read("severity=high,low&hours=24"));
  assert.equal(three.get("map"), "on");
});

test("only UUIDs open a report", () => {
  const id = "ABCDEF01-2345-6789-abcd-ef0123456789";
  assert.equal(validReportId(id), id);
  for (const invalid of [null, "", ".", "..", "123", id + "/", id.slice(1), "z" + id.slice(1)]) {
    assert.equal(validReportId(invalid), null);
  }
});

test("species URL choices round-trip and ignore unknown ids", () => {
  const filters = read("species=gaur,unknown&species=tiger");
  assert.deepEqual(filters.species, ["tiger", "gaur"]);
  const query = writeFilters(new URLSearchParams(), filters);
  assert.equal(query.get("species"), "tiger,gaur");
  assert.deepEqual(readFilters(query), filters);
  assert.deepEqual(read("species=reserve"), read(""));
});

test("species filtering excludes disasters and counts only animals matching other filters", () => {
  const tiger: Report = { ...first, id: "5", species: "tiger" };
  const disaster: Report = { ...first, id: "6", type: "disaster", species: null, hazard: "flood" };
  const reports = [...rows, tiger, disaster];
  const filters = read("species=tiger&severity=high");
  assert.deepEqual(filterReports(reports, filters, now), [tiger]);
  assert.deepEqual(filterReports(reports, read("species=tiger,asian_elephant"), now), [...rows.slice(0, 3), tiger]);
  assert.deepEqual([...counts(reports, filters, "species", now)], [["asian_elephant", 2], ["tiger", 1]]);
});
