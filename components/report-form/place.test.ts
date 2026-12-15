import assert from "node:assert/strict";
import test from "node:test";
import { VILLAGES, zoneById, zones } from "@/data/geo";
import { affectedChoices, doneHref, isPlacing, logHref, placeAt, pointHref, readPoint, zoneChoices } from "./place";

test("only staff can enter placement from the URL", () => {
  assert.equal(isPlacing(false, "?log=1&at=76,12"), false);
  assert.equal(isPlacing(true, "?log=1"), true);
  assert.equal(isPlacing(true, "?at=76,12"), false);
});

test("keyboard points resolve to their village or reserve zone", () => {
  const choices = zoneChoices();
  assert.equal(choices.length, zones.features.length + 3);
  assert.deepEqual([...new Set(choices.map(c => zoneById(c.zone)?.properties.village))],
    [...VILLAGES.map(v => v.id), null]);
  for (const { zone, point } of choices) {
    assert.deepEqual(placeAt(point), { zone, village: zoneById(zone)!.properties.village });
  }
  assert.equal(placeAt([0, 0]), null);
});

test("affected zones stay in the village or the reserve", () => {
  const first = zones.features[0].properties;
  assert.deepEqual(affectedChoices(first.id).map(c => c.zone),
    zones.features.filter(f => f.properties.village === first.village).map(f => f.properties.id));
  assert.deepEqual(affectedChoices(zoneChoices().at(-1)!.zone), zoneChoices().slice(-3));
});

test("logging, placing, saving and cancelling keep filters", () => {
  const log = logHref("?report=old&hours=24&type=conflict");
  assert.equal(log.has("report"), false);
  const at = pointHref(log.toString(), [1.23456789, -2]);
  assert.equal(at.get("log"), "1");
  assert.equal(at.get("at"), "1.234568,-2.000000");
  assert.deepEqual(readPoint(at), [1.234568, -2]);
  assert.equal(doneHref(at.toString()).toString(), "hours=24&type=conflict");
  assert.equal(doneHref(at.toString(), "new").toString(), "hours=24&type=conflict&report=new");
});

test("URL points must fit geographic bounds but can fall outside every zone", () => {
  assert.deepEqual(readPoint("?at=0,0"), [0, 0]);
  assert.deepEqual(readPoint("?at=-180,90"), [-180, 90]);
  assert.deepEqual(readPoint("?at=" + "0".repeat(62) + ",0"), [0, 0]);
  for (const value of ["0".repeat(63) + ",0", "181,0", "0,-91", "", "1", "1,", ",2", "1,2,3", "NaN,1", "1,Infinity", " ,2", "1,2x"])
    assert.equal(readPoint("?at=" + value), null);
});
