import assert from "node:assert/strict";
import test from "node:test";
import { CROPS } from "@/lib/types";
import { CROP_INFO } from "./crops";

test("crop names cover exactly the crop ids in order and are unique and non-empty", () => {
  assert.deepEqual(Object.keys(CROP_INFO), CROPS);
  const names = CROPS.map(id => CROP_INFO[id].name.trim());
  assert.ok(names.every(Boolean));
  assert.equal(new Set(names).size, CROPS.length);
});
