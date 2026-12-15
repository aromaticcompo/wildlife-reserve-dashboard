import type { Report } from "@/lib/types";
import type { LngLat } from "../region";

export const PINS = "report-pins";
export const CLUSTERS = "report-clusters";
export const COUNT = "report-cluster-count";
export const SELECTION = "report-pin-selection";
export const RING = "report-pin-ring";
export const OUTLINE = "report-pin-ring-outline";
export const REPORT_HIT_LAYERS = [PINS, CLUSTERS, COUNT];
export const CLUSTER_RADIUS = 36;
export const CLUSTER_MAX_ZOOM = 13;
export const PIN_RADIUS = { low: 5, medium: 7, high: 9, critical: 12 };

export function pinFeatures(rows: Report[], selected?: Report) {
  if (selected && !rows.some(row => row.id === selected.id)) rows = [...rows, selected];
  return {
    type: "FeatureCollection" as const,
    features: rows.map(({ id, type, severity, lng, lat }) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [lng, lat] },
      properties: { id, type, severity, radius: PIN_RADIUS[severity] },
    })),
  };
}

export function revealTarget(
  center: LngLat,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
  zoom: number,
) {
  if (zoom >= CLUSTER_MAX_ZOOM + 1 && x >= 40 && x <= width - 40 && y >= 40 && y <= height - 40) {
    return null;
  }
  return { center, zoom: Math.max(zoom, CLUSTER_MAX_ZOOM + 1) };
}
