import "server-only";
import type postgres from "postgres";
import type { Status } from "../types";
import { nextStatus, pickMoves, simulatedReport } from "./pick";

export const SIM_MARKER = "Simulator";
export const SIM_KEEP_DAYS = 4;
export const MOVE_IDLE_MINUTES = 30;

interface Result {
  skipped?: "stale" | "busy" | "duplicate";
  created?: string;
  moved: { id: string; from: Status; to: Status }[];
  deleted: number;
}

export async function runSimulation(
  db: postgres.Sql,
  { now = Date.now(), rand = Math.random, scheduledAt }: {
    now?: number; rand?: () => number; scheduledAt?: Date;
  } = {},
): Promise<Result> {
  return db.begin(async (tx): Promise<Result> => {
    const [{ locked }] = await tx`select pg_try_advisory_xact_lock(1100) as locked`;
    if (!locked) return { skipped: "busy", moved: [], deleted: 0 };
    if (scheduledAt && now - scheduledAt.getTime() > 30 * 60_000) {
      return { skipped: "stale", moved: [], deleted: 0 };
    }

    // Seed reports can have Simulator moves, but never a Simulator creation event.
    const simulated = tx`r.created_by_id is null and exists (
      select 1 from report_events e where e.report_id = r.id
        and e.status = 'new' and e.by_id is null and e.by_name = ${SIM_MARKER}
    )`;
    if (scheduledAt) {
      const prior = await tx`select 1 from reports r
        where r.reported_at >= ${scheduledAt} and ${simulated} limit 1`;
      if (prior.length) return { skipped: "duplicate", moved: [], deleted: 0 };
    }

    const input = simulatedReport(now, rand);
    const [{ id: created }] = await tx<{ id: string }[]>`
      with stamp as (select clock_timestamp() as ts), created as (
        insert into reports (type, species, crop, area_acres, hazard, affected_zones,
          village, zone, lng, lat, severity, status, source, summary, reported_at, updated_at,
          created_by_id, created_by_name)
        select ${input.type}, ${input.species}, ${input.crop}, ${input.areaAcres}, ${input.hazard},
          ${input.affectedZones}::text[], ${input.village}, ${input.zone}, ${input.lng}, ${input.lat},
          ${input.severity}, 'new', ${input.source}, ${input.summary}, ts, ts, null, null
        from stamp returning id, status, reported_at
      )
      insert into report_events (report_id, status, by_id, by_name, at)
      select id, status, null, ${SIM_MARKER}, reported_at from created returning report_id as id`;

    const candidates = await tx<{ id: string; status: Status }[]>`
      select id, status from reports where created_by_id is null and status <> 'resolved'
        and updated_at < now() - make_interval(mins => ${MOVE_IDLE_MINUTES})
        and id <> ${created} for update skip locked`;
    const moved: Result["moved"] = [];
    for (const { id, status: from } of pickMoves(candidates, rand)) {
      const to = nextStatus(from);
      if (!to) continue;
      await tx`
        with changed as (
          update reports set status = ${to}, updated_at = clock_timestamp()
          where id = ${id} returning id, status, updated_at
        )
        insert into report_events (report_id, status, by_id, by_name, at)
        select id, status, null, ${SIM_MARKER}, updated_at from changed`;
      moved.push({ id, from, to });
    }

    const deleted = await tx`delete from reports r
      where r.reported_at < now() - make_interval(days => ${SIM_KEEP_DAYS}) and ${simulated}`;
    return { created, moved, deleted: deleted.count };
  });
}
