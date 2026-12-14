import {
  REPORT_TYPES, SEVERITIES, STATUSES,
  type ReportFilters,
} from "@/lib/types";

export class BadRequest extends Error {}

function list<T extends string>(params: URLSearchParams, key: string, allowed?: readonly T[]): T[] | undefined {
  const raw = params.getAll(key).flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean);
  if (!raw.length) return undefined;
  if (allowed) {
    const bad = raw.filter((v) => !allowed.includes(v as T));
    if (bad.length) throw new BadRequest(`Unknown ${key}: ${bad.join(", ")}. Use one of: ${allowed.join(", ")}.`);
  }
  return raw as T[];
}

function time(params: URLSearchParams, key: string): string | undefined {
  const v = params.get(key);
  if (!v) return undefined;
  const d = new Date(v);
  if (Number.isNaN(+d)) throw new BadRequest(`${key} must be an ISO date or time.`);
  return d.toISOString();
}

/**
 * Reads filters from the query string. Each list filter takes repeated keys or
 * commas: ?type=sighting,conflict&severity=critical. `hours=24` is a shortcut
 * for `since` = 24 hours ago.
 */
export function parseFilters(params: URLSearchParams): ReportFilters {
  let since = time(params, "since");
  const hours = params.get("hours");
  if (hours) {
    const h = Number(hours);
    if (!(h > 0)) throw new BadRequest("hours must be a positive number.");
    since = new Date(Date.now() - h * 3_600_000).toISOString();
  }
  return {
    type: list(params, "type", REPORT_TYPES),
    severity: list(params, "severity", SEVERITIES),
    status: list(params, "status", STATUSES),
    village: list<string>(params, "village"),
    since,
    until: time(params, "until"),
  };
}
