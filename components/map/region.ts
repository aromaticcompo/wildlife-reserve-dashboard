// Where the map looks. The ground is real (the Kabini reservoir's forest edge
// in the Western Ghats); every name drawn on it is fictional.

export type LngLat = [lng: number, lat: number];
export type Bounds = [southWest: LngLat, northEast: LngLat];

export const REGION = {
  /** Villages, fields and the reservoir edge, with the reserve to the south. */
  bounds: [[76.18, 11.87], [76.36, 12.04]] as Bounds,
  /** Panning stops a little outside the region. */
  maxBounds: [[76.08, 11.79], [76.46, 12.12]] as Bounds,
  /** Whole region fits at this zoom on a laptop screen. */
  minZoom: 10.5,
  /** One village's rooftops; satellite detail runs out past this. */
  maxZoom: 18,
} as const;

/** Contains a point inside the bounds (inclusive). */
export function contains([[w, s], [e, n]]: Bounds, [lng, lat]: LngLat): boolean {
  return lng >= w && lng <= e && lat >= s && lat <= n;
}
