import assert from "node:assert/strict";
import test from "node:test";
import type { Report } from "@/lib/types";
import { reportHref, villageHref, villageSummary } from "./villagePopup";

const now = Date.parse("2026-01-12T12:00:00Z");
function report(age: number, status: Report["status"] = "new", village = "a"): Report {
  const reportedAt = new Date(now - age * 3600000).toISOString();
  return {
    id: String(age), type: "sighting", species: "gaur", crop: null, areaAcres: null,
    hazard: null, affectedZones: [], village, zone: "zone", lat: 12, lng: 76,
    severity: "high", status, source: "ranger", summary: "", reportedAt,
    updatedAt: reportedAt, createdBy: null,
  };
}

test("counts all open reports in range and shows the newest three of any status", () => {
  const rows = [report(24), report(3), report(1, "resolved"), report(2, "responding"),
    report(25), report(0, "new", "b")];
  assert.deepEqual(villageSummary(rows, "a", "24", now), {
    open: 3, latest: [rows[2], rows[3], rows[1]],
  });
  assert.equal(villageSummary(rows, "a", "all", now).open, 4);
});

test("no matching reports", () => {
  assert.deepEqual(villageSummary([report(25)], "a", "24", now), { open: 0, latest: [] });
});

const search = new URLSearchParams("hours=24&village=a,b&village=c&report=old&type=conflict");
test("village link replaces every village and removes the selected report", () => {
  assert.equal(villageHref(search, "d").toString(), "hours=24&village=d&type=conflict");
  assert.equal(search.get("report"), "old");
});

test("report link changes only the selected report", () => {
  assert.equal(reportHref(search, "new").toString(), "hours=24&village=a%2Cb&village=c&report=new&type=conflict");
  assert.equal(search.get("report"), "old");
});
