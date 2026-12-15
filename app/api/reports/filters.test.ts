import assert from "node:assert/strict";
import { test } from "node:test";
import { BadRequest, parseFilters } from "./filters";

const p = (q: string) => parseFilters(new URLSearchParams(q));

test("no params gives no filters", () => {
  assert.deepEqual(p(""), {
    type: undefined, severity: undefined, status: undefined, village: undefined, since: undefined, until: undefined,
  });
});

test("lists take commas, repeats and stray spaces", () => {
  assert.deepEqual(p("type=sighting, conflict&type=disaster").type, ["sighting", "conflict", "disaster"]);
  assert.deepEqual(p("village=malegudda,&village=").village, ["malegudda"]);
  assert.deepEqual(p("severity=low,high&severity=critical").severity, ["low", "high", "critical"]);
  assert.deepEqual(p("status=new,responding&status=resolved").status, ["new", "responding", "resolved"]);
  assert.deepEqual(p("village=malegudda,kerehalli&village=siddanur").village, ["malegudda", "kerehalli", "siddanur"]);
});

test("unknown enum values are rejected with the allowed list", () => {
  assert.throws(() => p("severity=urgent"), (e: unknown) =>
    e instanceof BadRequest && /urgent/.test(e.message) && /critical/.test(e.message));
  assert.throws(() => p("status=closed"), BadRequest);
  assert.throws(() => p("type=sighting,bogus"), BadRequest);
});

test("times are normalised to ISO and bad ones rejected", () => {
  assert.equal(p("since=2026-12-01").since, "2026-12-01T00:00:00.000Z");
  assert.equal(p("until=2026-12-01T12:34:56%2B05:30").until, "2026-12-01T07:04:56.000Z");
  assert.equal(p("since=2026-12-01T12:34").since, "2026-12-01T12:34:00.000Z");
  for (const bad of ["yesterday", "12/01/2026", "2026-02-30", "0000-01-01", "0001-01-01T00:00%2B01:00", "2026-01-01T99:00Z"]) {
    assert.throws(() => p(`until=${bad}`), BadRequest);
  }
});

test("scalar filters reject repeated keys", () => {
  for (const query of ["hours=24&hours=bad", "since=2026-01-01&since=bad", "until=2026-01-01&until=2026-01-01"]) {
    assert.throws(() => p(query), BadRequest);
  }
});

test("hours overrides since and must be positive", () => {
  const before = Date.now();
  const since = Date.parse(p("since=2020-01-01&hours=24").since!);
  assert.ok(Math.abs(since - (before - 86_400_000)) < 5_000);
  assert.ok(p("hours=1.5").since);
  for (const bad of ["", "0x18", "0b11", "1e2", "0", "-3", "abc", "Infinity", "1e20", "20000000"]) {
    assert.throws(() => p(`hours=${bad}`), BadRequest);
  }
});
