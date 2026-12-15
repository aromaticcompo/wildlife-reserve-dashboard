import type { StyleSpecification } from "maplibre-gl";

/** MapTiler's satellite imagery (TileJSON); it brings its own attribution and zoom range. */
export function satelliteTilesUrl(key: string): string {
  return `https://api.maptiler.com/tiles/satellite-v2/tiles.json?key=${encodeURIComponent(key)}`;
}

/**
 * The base map: satellite imagery only. No labels, roads or borders from the
 * provider, so the only names on the map are our fictional ones.
 */
export function satelliteStyle(key: string): StyleSpecification {
  return {
    version: 8,
    glyphs: `https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=${encodeURIComponent(key)}`,
    sources: {
      satellite: { type: "raster", url: satelliteTilesUrl(key), tileSize: 512 },
    },
    layers: [
      // Shown while tiles load, so the screen never flashes white.
      { id: "background", type: "background", paint: { "background-color": "#2e3a2f" } },
      { id: "satellite", type: "raster", source: "satellite", paint: { "raster-fade-duration": 150 } },
    ],
  };
}

/** The key the browser uses. Inlined at build time, so a missing key needs a rebuild. */
export function mapTilerKey(): string | undefined {
  return process.env.NEXT_PUBLIC_MAPTILER_KEY || undefined;
}
