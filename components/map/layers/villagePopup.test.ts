import assert from "node:assert/strict";
import test from "node:test";
import type { Report } from "@/lib/types";
import { popupPlacement, reportHref, villageHref, villageSummary } from "./villagePopup";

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

const viewport = { width: 375, height: 500 };
const popup = { width: 280, height: 100 };

test("avoids labels even when the clear side has less room", () => {
  const point = { x: 180, y: 200 };
  assert.deepEqual(popupPlacement(point, [{ x: 160, y: 240 }], popup, viewport),
    { left: 40, top: 82 });
  assert.deepEqual(popupPlacement(point, [], popup, viewport), { left: 40, top: 218 });
});

test("counts labels inside the horizontally clamped popup on each side", () => {
  const others = [{ x: 270, y: 180 }, { x: 260, y: 220 }, { x: 50, y: 350 }];
  assert.deepEqual(popupPlacement({ x: 10, y: 280 }, others, popup, viewport, 140),
    { left: 8, top: 298 });
});

test("prioritizes fit and clamps at the right and top edges", () => {
  const point = { x: 370, y: 400 };
  const others = [{ x: 350, y: 320 }];
  assert.deepEqual(popupPlacement(point, others, popup, viewport, 140),
    { left: 87, top: 282 });
  assert.equal(popupPlacement(point, [], { ...popup, height: 600 }, viewport, 140).top, 8);
});

test("places Malegudda to the right to keep Hosakoppa visible", () => {
  const result = popupPlacement({ x: 693, y: 115 }, [{ x: 614, y: 184 }],
    { width: 280, height: 179 }, { width: 1120, height: 839 }, 96);
  assert.deepEqual(result, { left: 757, top: 25.5 });
});

test("clamps side placements vertically and prefers right on a tie", () => {
  const view = { width: 900, height: 500 };
  const point = { x: 450, y: 20 };
  const below = { x: 450, y: 80 };
  assert.deepEqual(popupPlacement(point, [below], popup, view), { left: 466, top: 8 });
  assert.deepEqual(popupPlacement(point, [below, { x: 600, y: 15 }], popup, view),
    { left: 154, top: 8 });
  assert.deepEqual(popupPlacement({ x: 450, y: 480 }, [{ x: 450, y: 420 }], popup, view),
    { left: 466, top: 392 });
});

test("prefers below even when above has more space", () => {
  assert.deepEqual(popupPlacement({ x: 450, y: 350 }, [], popup, { width: 900, height: 500 }),
    { left: 310, top: 368 });
});

test("uses the full height beside the label when neither vertical placement fits", () => {
  assert.deepEqual(popupPlacement({ x: 450, y: 250 }, [], { width: 280, height: 400 },
    { width: 900, height: 500 }, 100), { left: 516, top: 50 });
});
