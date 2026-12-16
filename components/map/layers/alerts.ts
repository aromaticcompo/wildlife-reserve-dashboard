import type { FeatureCollection } from "geojson";
import { filterReports, type Filters } from "@/components/reports/helpers";
import { zoneById, type Shape } from "@/data/geo";
import { SEVERITIES, type Report } from "@/lib/types";

export const ALERT_ZONES = "alert-zones";
export const ALERT_FILL = "alert-zones-fill";
export const ALERT_LINE = "alert-zones-line";

type AlertProperties = Pick<Report, "hazard" | "severity"> & { zone: string; reportId: string };

export function alertZones(rows: Report[], hours: Filters["hours"], now: number) {
  const winners = new Map<string, Report>();
  for (const row of filterReports(rows, { hours }, now)) {
    if (row.type !== "disaster" || row.status === "resolved") continue;
    for (const zone of row.affectedZones) {
      const current = winners.get(zone);
      if (!current || SEVERITIES.indexOf(row.severity) > SEVERITIES.indexOf(current.severity) ||
        (row.severity === current.severity && Date.parse(row.reportedAt) > Date.parse(current.reportedAt))) {
        winners.set(zone, row);
      }
    }
  }

  const result: FeatureCollection<Shape, AlertProperties> = { type: "FeatureCollection", features: [] };
  for (const [zone, row] of winners) {
    const feature = zoneById(zone);
    if (!feature) continue;
    result.features.push({
      type: "Feature", geometry: feature.geometry,
      properties: { zone, reportId: row.id, hazard: row.hazard, severity: row.severity },
    });
  }
  return result;
}
