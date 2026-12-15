import assert from "node:assert/strict";
import test from "node:test";
import type { Report } from "@/lib/types";
import {
  coordinates, counts, cropLabel, filterReports, groupReports, labels, place, reportSummary, readFilters,
  relativeTime, subject, writeFilters,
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
  assert.deepEqual(filterReports(rows, read("severity=high,low&status=new&village=malegudda")), rows.slice(0, 2));
  assert.deepEqual(filterReports(rows, read("village=reserve")), rows.slice(2));
});

test("option totals ignore their own filter and respect the others", () => {
  const filters = read("severity=high&status=new");
  assert.deepEqual([...counts(rows, filters, "severity")], [["high", 2], ["low", 1]]);
  assert.deepEqual([...counts(rows, filters, "status")], [["new", 2], ["resolved", 1]]);
  assert.deepEqual([...counts(rows, filters, "village")], [["malegudda", 1], ["reserve", 1]]);
  assert.deepEqual([...counts(rows, filters, "type")], [["sighting", 2]]);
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
