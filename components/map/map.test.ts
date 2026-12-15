import assert from "node:assert/strict";
import { test } from "node:test";
import { REGION, contains, effectiveMinZoom } from "./region";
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
  assert.equal(style.glyphs, "https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=a%20b%26c");
});

test("desktop zoom respects the pan limits and still shows the padded region", () => {
  const zoom = effectiveMinZoom(REGION.maxBounds, 1120, 840);
  assert.ok(zoom > REGION.minZoom);
  const world = 512 * 2 ** zoom;
  assert.ok(Math.abs(world * (76.46 - 76.08) / 360 - 1120) < 1e-5);
  const [[west, south], [east, north]] = REGION.bounds;
  const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI);
  assert.ok(world * (east - west) / 360 <= 1120 - 48);
  assert.ok(world * (y(north) - y(south)) <= 840 - 48);
});

test("phone map keeps the configured minimum", () => {
  assert.equal(effectiveMinZoom(REGION.maxBounds, 375, 487), 10.5);
});

test("growing either viewport dimension can raise the minimum zoom", () => {
  const desktop = effectiveMinZoom(REGION.maxBounds, 1120, 840);
  assert.ok(effectiveMinZoom(REGION.maxBounds, 1440, 840) > desktop);
  assert.ok(effectiveMinZoom(REGION.maxBounds, 1120, 1200) > desktop);
});
