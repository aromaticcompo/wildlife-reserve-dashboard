import { place, subject } from "@/components/reports/helpers";
import type { Report } from "@/lib/types";

export function bannerState(baseline: Set<string>, rows: Report[], dismissed: Set<string>) {
  const waiting = rows.filter(row => row.severity === "critical" && row.status !== "resolved" &&
    !baseline.has(row.id) && !dismissed.has(row.id))
    .sort((a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt));
  if (!waiting.length) return null;
  return { report: waiting[0], more: waiting.length - 1, ids: waiting.map(row => row.id) };
}

export function bannerText(report: Report) {
  return `Critical: ${subject(report)}, ${place(report.zone)}`;
}

export function moreText(n: number) {
  return n ? `and ${n} more` : "";
}

const key = "dismissed-alerts";

export function readDismissed(): Set<string> {
  try {
    const ids: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    if (Array.isArray(ids) && ids.every(id => typeof id === "string")) return new Set(ids);
  } catch {
    // Storage may be blocked or contain invalid JSON.
  }
  return new Set();
}

export function saveDismissed(ids: Set<string>) {
  try {
    sessionStorage.setItem(key, JSON.stringify([...ids]));
  } catch {
    // In-memory dismissals still work when storage is blocked.
  }
}
