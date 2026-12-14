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
});

test("unknown enum values are rejected with the allowed list", () => {
  assert.throws(() => p("severity=urgent"), (e: unknown) =>
    e instanceof BadRequest && /urgent/.test(e.message) && /critical/.test(e.message));
  assert.throws(() => p("status=closed"), BadRequest);
  assert.throws(() => p("type=sighting,bogus"), BadRequest);
});

test("times are normalised to ISO and bad ones rejected", () => {
  assert.equal(p("since=2026-12-01").since, "2026-12-01T00:00:00.000Z");
  assert.throws(() => p("until=yesterday"), BadRequest);
});

test("hours overrides since and must be positive", () => {
  const before = Date.now();
  const since = Date.parse(p("since=2020-01-01&hours=24").since!);
  assert.ok(Math.abs(since - (before - 86_400_000)) < 5_000);
  for (const bad of ["0", "-3", "abc"]) assert.throws(() => p(`hours=${bad}`), BadRequest);
});
