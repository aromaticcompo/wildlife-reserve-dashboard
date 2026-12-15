import { filterReports, type Filters } from "@/components/reports/helpers";
import type { Report } from "@/lib/types";

export function villageSummary(rows: Report[], villageId: string, hours: Filters["hours"], now: number) {
  const matches = filterReports(rows.filter(row => row.village === villageId), {
    hours, type: [], severity: [], status: [], village: [],
  }, now);
  return {
    open: matches.filter(row => row.status !== "resolved").length,
    latest: matches.sort((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt)).slice(0, 3),
  };
}

export function villageHref(search: string | URLSearchParams, villageId: string) {
  const query = new URLSearchParams(search);
  query.set("village", villageId);
  query.delete("report");
  return query;
}

export function reportHref(search: string | URLSearchParams, reportId: string) {
  const query = new URLSearchParams(search);
  query.set("report", reportId);
  return query;
}
