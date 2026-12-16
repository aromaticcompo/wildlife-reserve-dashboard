import { parseNewReport } from "../../app/api/reports/new-report";
import { makeReport } from "../../db/seed-data";
import { STATUSES, type ReportType, type Status } from "../types";

export const SIM_TYPE_WEIGHTS: [ReportType, number][] = [
  ["sighting", 45], ["crop_damage", 30], ["conflict", 18], ["disaster", 7],
];

export function simulatedReport(now: number, rand: () => number) {
  const row = makeReport(now, rand, { typeWeights: SIM_TYPE_WEIGHTS, maxAgeDays: 0 });
  const { type, severity, source, lng, lat, summary } = row;
  return parseNewReport({
    type, severity, source, lng, lat, summary,
    ...(type === "disaster"
      ? { hazard: row.hazard, affectedZones: row.affected_zones }
      : { species: row.species }),
    ...(type === "crop_damage" && { crop: row.crop, areaAcres: row.area_acres }),
  });
}

export function nextStatus(status: Status): Status | null {
  return STATUSES[STATUSES.indexOf(status) + 1] ?? null;
}

export function pickMoves<T extends { id: string }>(candidates: T[], rand: () => number, max = 3): T[] {
  const pool = [...new Map(candidates.map(c => [c.id, c])).values()];
  const picks: T[] = [];
  while (pool.length && picks.length < max) {
    const index = Math.floor(rand() * pool.length);
    picks.push(pool[index]);
    pool[index] = pool[pool.length - 1];
    pool.pop();
  }
  return picks;
}
