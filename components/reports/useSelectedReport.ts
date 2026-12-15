"use client";

import { validReportId } from "./helpers";
import { useSearchParams } from "next/navigation";

export function replaceQuery(query: URLSearchParams) {
  const url = new URL(window.location.href);
  url.search = query.toString();
  window.history.replaceState(null, "", url);
}

export function useSelectedReport() {
  const reportId = validReportId(useSearchParams().get("report"));
  function selectReport(id: string | null) {
    const query = new URLSearchParams(window.location.search);
    if (id) query.set("report", id);
    else query.delete("report");
    replaceQuery(query);
  }
  return { reportId, selectReport };
}
