import { SEED_VILLAGES } from "@/db/seed-places";
import {
  REPORT_TYPES, SEVERITIES, STATUSES,
  type ReportFilters,
} from "@/lib/types";

export class BadRequest extends Error {}

const VILLAGE_IDS = SEED_VILLAGES.map(({ id }) => id);
const ISO_TIME = /^(\d{4}-\d{2}-\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

function list<T extends string>(params: URLSearchParams, key: string, allowed: readonly T[]): T[] | undefined {
  const raw = params.getAll(key).flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean);
  if (!raw.length) return undefined;
  const bad = raw.filter((v) => !allowed.includes(v as T));
  if (bad.length) throw new BadRequest(`Unknown ${key}: ${bad.join(", ")}. Use one of: ${allowed.join(", ")}.`);
  return raw as T[];
}

// PostgreSQL has no year zero, and expanded ISO years are outside this API's format.
function supportedTime(date: Date): boolean {
  const year = date.getUTCFullYear();
  return year >= 1 && year <= 9999;
}

function scalar(params: URLSearchParams, key: string): string | undefined {
  const values = params.getAll(key);
  if (values.length > 1) throw new BadRequest(`${key} must appear only once.`);
  return values[0];
}

function time(params: URLSearchParams, key: string): string | undefined {
  const v = scalar(params, key);
  if (!v) return undefined;
  const [, day, offset] = ISO_TIME.exec(v) ?? [];
  const d = new Date(day && v !== day && !offset ? `${v}Z` : v);
  if (!day || day.startsWith("0000") || !supportedTime(d) || new Date(day).toJSON()?.slice(0, 10) !== day) {
    throw new BadRequest(`${key} must be an ISO date or time.`);
  }
  return d.toISOString();
}

/**
 * Reads filters from the query string. Each list filter takes repeated keys or
 * commas: ?type=sighting,conflict&severity=critical. `hours=24` is a shortcut
 * for `since` = 24 hours ago.
 */
export function parseFilters(params: URLSearchParams): ReportFilters {
  let since = time(params, "since");
  const hours = scalar(params, "hours");
  if (hours !== undefined) {
    if (!/^\d+(?:\.\d+)?$/.test(hours)) throw new BadRequest("hours must be a decimal number.");
    const h = Number(hours);
    const start = new Date(Date.now() - h * 3_600_000);
    if (!(h > 0) || !supportedTime(start)) {
      throw new BadRequest("hours must be a positive number within the supported date range.");
    }
    since = start.toISOString();
  }
  return {
    type: list(params, "type", REPORT_TYPES),
    severity: list(params, "severity", SEVERITIES),
    status: list(params, "status", STATUSES),
    village: list(params, "village", VILLAGE_IDS),
    since,
    until: time(params, "until"),
  };
}
