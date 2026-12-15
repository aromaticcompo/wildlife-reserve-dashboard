import assert from "node:assert/strict";
import { test } from "node:test";
import { REGION, contains } from "./region";
import { satelliteStyle, satelliteTilesUrl } from "./style";

test("region bounds are well formed and inside the pan limits", () => {
  const [[w, s], [e, n]] = REGION.bounds;
  assert.ok(w < e && s < n);
  assert.ok(contains(REGION.maxBounds, REGION.bounds[0]) && contains(REGION.maxBounds, REGION.bounds[1]));
  // Kabini forest edge, Western Ghats.
  assert.ok(contains(REGION.bounds, [76.27, 11.95]));
});

test("zoom runs from the whole region down to rooftops", () => {
  assert.equal(REGION.minZoom, 10.5);
  assert.equal(REGION.maxZoom, 18);
});

test("the style is satellite only, with the key escaped", () => {
  const style = satelliteStyle("a b&c");
  assert.deepEqual(style.layers.map((l) => l.type), ["background", "raster"]);
  assert.deepEqual(style.sources, {
    satellite: { type: "raster", url: satelliteTilesUrl("a b&c"), tileSize: 512 },
  });
  assert.equal(satelliteTilesUrl("a b&c"), "https://api.maptiler.com/tiles/satellite-v2/tiles.json?key=a%20b%26c");
  assert.ok(!JSON.stringify(style).includes("glyphs"), "no provider labels");
});
