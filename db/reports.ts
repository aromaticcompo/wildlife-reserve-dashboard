import "server-only";
import type { ISql } from "postgres";
import { sql } from "@/lib/db";
import type { Report, ReportFilters, ReportWithEvents, StaffRef, Status, StatusEvent } from "@/lib/types";

interface ReportRow {
  id: string; type: Report["type"]; species: Report["species"]; crop: string | null;
  area_acres: string | null; hazard: Report["hazard"]; affected_zones: string[];
  village: string | null; zone: string; lng: number; lat: number;
  severity: Report["severity"]; status: Report["status"]; source: Report["source"];
  summary: string; reported_at: Date; updated_at: Date;
  created_by_id: string | null; created_by_name: string | null;
}

function toReport(r: ReportRow): Report {
  return {
    id: r.id, type: r.type, species: r.species, crop: r.crop,
    areaAcres: r.area_acres === null ? null : Number(r.area_acres),
    hazard: r.hazard, affectedZones: r.affected_zones, village: r.village, zone: r.zone,
    lng: r.lng, lat: r.lat, severity: r.severity, status: r.status, source: r.source,
    summary: r.summary, reportedAt: r.reported_at.toISOString(), updatedAt: r.updated_at.toISOString(),
    createdBy: r.created_by_id ? { id: r.created_by_id, name: r.created_by_name ?? "" } : null,
  };
}

/** Reports matching every given filter, newest first. */
export async function listReports(f: ReportFilters = {}, limit = 500): Promise<Report[]> {
  const db = sql();
  const conds = [
    f.type?.length ? db`type = any(${f.type}::report_type[])` : null,
    f.severity?.length ? db`severity = any(${f.severity}::severity[])` : null,
    f.status?.length ? db`status = any(${f.status}::report_status[])` : null,
    f.village?.length ? db`village = any(${f.village})` : null,
    f.since ? db`reported_at >= ${f.since}` : null,
    f.until ? db`reported_at < ${f.until}` : null,
  ].filter((c) => c !== null);
  const where = conds.reduce((acc, c, i) => (i === 0 ? db`where ${c}` : db`${acc} and ${c}`), db``);
  const rows = await db<ReportRow[]>`
    select * from reports ${where} order by reported_at desc limit ${limit}`;
  return rows.map(toReport);
}

/** One report with its status timeline, or null. */
export async function getReport(id: string): Promise<ReportWithEvents | null> {
  return readReport(sql(), id);
}

async function readReport(db: ISql, id: string): Promise<ReportWithEvents | null> {
  const [row] = await db<ReportRow[]>`select * from reports where id = ${id}`;
  if (!row) return null;
  const events = await db<{ id: string; status: StatusEvent["status"]; at: Date; by_id: string | null; by_name: string | null; note: string | null }[]>`
    select id, status, at, by_id, by_name, note from report_events where report_id = ${id} order by at`;
  return {
    ...toReport(row),
    events: events.map((e) => ({
      id: e.id, reportId: row.id, status: e.status, at: e.at.toISOString(), note: e.note,
      by: e.by_id ? { id: e.by_id, name: e.by_name ?? "" } : null,
    })),
  };
}

export async function setReportStatus(id: string, status: Status, staff: StaffRef) {
  return sql().begin(async (tx) => {
    const [row] = await tx`select status from reports where id = ${id} for update`;
    if (!row) return "not_found" as const;
    const [actor] = await tx<StaffRef[]>`select id, name from staff where id = ${staff.id} for key share`;
    if (!actor) return "forbidden" as const;
    if (row.status === status) return "unchanged" as const;

    await tx`with changed as (
      update reports set status = ${status}, updated_at = clock_timestamp() where id = ${id}
      returning id, status, updated_at as ts
    )
    insert into report_events (report_id, status, by_id, by_name, note, at)
      select id, status, ${actor.id}, ${actor.name}, null, ts from changed`;
    return (await readReport(tx, id)) ?? "not_found" as const;
  });
}

export async function createReport(
  input: Omit<Report, "id" | "status" | "reportedAt" | "updatedAt" | "createdBy">,
  staff: StaffRef,
) {
  return sql().begin(async (tx) => {
    const [actor] = await tx<StaffRef[]>`select id, name from staff where id = ${staff.id} for key share`;
    if (!actor) return "forbidden" as const;
    const [row] = await tx<ReportRow[]>`
      with stamp as (select clock_timestamp() as ts), created as (
        insert into reports (type, species, crop, area_acres, hazard, affected_zones,
          village, zone, lng, lat, severity, status, source, summary, reported_at, updated_at,
          created_by_id, created_by_name)
        select ${input.type}, ${input.species}, ${input.crop}, ${input.areaAcres}, ${input.hazard},
          ${input.affectedZones}::text[], ${input.village}, ${input.zone}, ${input.lng}, ${input.lat},
          ${input.severity}, 'new', ${input.source}, ${input.summary}, ts, ts, ${actor.id}, ${actor.name}
        from stamp returning *
      ), logged as (
        insert into report_events (report_id, status, by_id, by_name, note, at)
        select id, status, created_by_id, created_by_name, null, reported_at from created
      )
      select * from created`;
    return toReport(row);
  });
}
