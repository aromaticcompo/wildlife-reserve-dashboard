"use client";

import { useEffect, useRef, useState } from "react";
import { reportHref } from "@/components/map/layers/villagePopup";
import { useReports } from "@/components/reports/useReports";
import { replaceQuery } from "@/components/reports/useSelectedReport";
import type { Report } from "@/lib/types";
import { bannerState, bannerText, moreText, readDismissed, saveDismissed } from "./banner";

const button = "min-h-11 font-semibold underline focus-visible:outline-2 focus-visible:outline-white";

export function FlashBanner() {
  const { snapshot, retry } = useReports<{ reports: Report[] }>("/api/reports", true);
  const baseline = useRef<Set<string> | null>(null);
  const [dismissed, setDismissed] = useState(readDismissed);
  const [state, setState] = useState<ReturnType<typeof bannerState>>(null);

  useEffect(() => {
    window.addEventListener("report-saved", retry);
    return () => window.removeEventListener("report-saved", retry);
  }, [retry]);

  useEffect(() => {
    if (!snapshot) return;
    const rows = snapshot.data.reports;
    if (baseline.current === null) {
      baseline.current = new Set(rows.map(row => row.id));
      return;
    }
    setState(bannerState(baseline.current, rows, dismissed));
  }, [snapshot, dismissed]);

  if (!state) return null;
  const { report, more, ids } = state;
  const suffix = moreText(more);

  function dismiss() {
    const next = new Set([...dismissed, ...ids]);
    saveDismissed(next);
    setDismissed(next);
  }

  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 bg-alert px-4 py-2 text-sm text-white">
      <span>{bannerText(report)}{suffix && <>{" "}<span className="whitespace-nowrap">{suffix}</span></>}</span>
      <button type="button" className={button}
        onClick={() => replaceQuery(reportHref(window.location.search, report.id))}>Show report</button>
      <button type="button" className={button} onClick={dismiss}>Dismiss</button>
    </div>
  );
}
