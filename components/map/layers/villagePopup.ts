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

type Point = { x: number; y: number };
type Size = { width: number; height: number };

export function popupMaxHeight({ x, y }: Point, width: number, view: Size, labelWidth: number) {
  const sideSpace = Math.max(x, view.width - x) - labelWidth / 2 - 16 - 8;
  return sideSpace >= width ? view.height - 16 : Math.max(y, view.height - y) - 26;
}

export function popupPlacement({ x, y }: Point, others: Point[], popup: Size, view: Size, labelWidth = 0) {
  const width = Math.min(popup.width, view.width - 16);
  const height = Math.min(popup.height, popupMaxHeight({ x, y }, width, view, labelWidth));
  const left = Math.max(8, Math.min(x - width / 2, view.width - width - 8));
  const top = Math.max(8, Math.min(y - height / 2, view.height - height - 8));
  const offset = labelWidth / 2 + 16;

  // Stable sorting preserves the preferred order for equally clear placements.
  const candidates = [
    { left, top: y + 18 },
    { left, top: y - 18 - height },
    { left: x + offset, top },
    { left: x - offset - width, top },
  ];
  function covered(rect: { left: number; top: number }) {
    return others.filter(p =>
      p.x >= rect.left && p.x <= rect.left + width &&
      p.y >= rect.top && p.y <= rect.top + height
    ).length;
  }
  return candidates
    .filter(rect => rect.left >= 8 && rect.left + width <= view.width - 8 &&
      rect.top >= 8 && rect.top + height <= view.height - 8)
    .sort((a, b) => covered(a) - covered(b))[0];
}
