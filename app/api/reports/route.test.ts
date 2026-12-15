import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { GET as getDetail } from "./[id]/route";
import { GET as getList } from "./route";

test("the list returns a JSON 400 with no-store for invalid filters", async () => {
  for (const query of ["village=malegudda,unknown", "severity=urgent", "hours=Infinity", "since=12/01/2026"]) {
    const response = await getList(new NextRequest(`http://localhost/api/reports?${query}`));
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(typeof (await response.json()).error, "string");
  }
});

test("the detail returns a JSON 404 for a non-UUID id", async () => {
  const id = "not-a-uuid";
  const response = await getDetail(new NextRequest(`http://localhost/api/reports/${id}`), {
    params: Promise.resolve({ id }),
  });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Report not found." });
});
