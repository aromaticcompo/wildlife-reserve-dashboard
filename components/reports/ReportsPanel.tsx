"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Report, ReportWithEvents } from "@/lib/types";
import {
  coordinates, counts, facets, filterReports, groupReports, groups, labels, optionLabel, options,
  place, reportSummary, ranges, readFilters, relativeTime, subject, writeFilters, type Filters,
} from "./helpers";
import { useReports } from "./useReports";
import { replaceQuery, useSelectedReport } from "./useSelectedReport";
import styles from "./reports.module.css";

function Skeleton() {
  return <div role="status" aria-label="Loading reports" className="space-y-4 py-4">
    {[1, 2, 3].map(i => <div key={i} className="h-14 rounded bg-page" />)}
  </div>;
}

function Failure({ retry }: { retry: () => void }) {
  return <p role="alert" className="py-2">Couldn’t load report data. <button onClick={retry}>Retry</button></p>;
}

function Badges({ row }: { row: Report }) {
  return <span className="flex gap-2 text-xs">
    <span data-severity={row.severity} className={styles.severity}>{labels[row.severity]}</span>
    <span className="rounded bg-forest-50 px-2 py-1 text-forest-800">{labels[row.status]}</span>
  </span>;
}

function absolute(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function Detail({ id, close }: { id: string; close: () => void }) {
  const { snapshot, failed, retry } = useReports<{ report: ReportWithEvents }>("/api/reports/" + encodeURIComponent(id));
  const row = snapshot?.data.report;
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
  }, []);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [close]);

  return <section className={styles.detail} aria-label="Report details">
    <button ref={back} onClick={close}>Back to reports</button>
    {failed ? <Failure retry={retry} /> : !row ? <Skeleton /> : <>
      <p className="mt-3 text-muted">{labels[row.type]}</p>
      <h3 className="mb-1 text-lg font-semibold">{subject(row)}</h3>
      <p className="mb-3">{place(row.zone)}</p>
      <Badges row={row} />
      {/* Issue #14: staff status-change buttons go here. */}
      <p className="my-4 whitespace-pre-wrap">{row.summary}</p>
      <dl>
        {row.areaAcres !== null && <><dt>Area damaged</dt><dd>{row.areaAcres} acres</dd></>}
        {row.affectedZones.length > 0 && <><dt>Affected zones</dt><dd>{row.affectedZones.map(place).join(", ")}</dd></>}
        <dt>Coordinates</dt><dd>{coordinates(row.lat, row.lng)}</dd>
        <dt>Source</dt><dd>{labels[row.source]}</dd>
        <dt>Logged by</dt><dd>{row.createdBy?.name ?? "Seed data"}</dd>
        <dt>Reported</dt><dd>{absolute(row.reportedAt)}</dd>
        <dt>Updated</dt><dd>{absolute(row.updatedAt)}</dd>
      </dl>
      <h4 className="mt-5 mb-3 font-semibold">Status timeline</h4>
      <ol className="border-l border-forest-300 pl-3">
        {row.events.map(event => <li key={event.id} className="mb-4">
          <strong>{labels[event.status]}</strong>
          <div>{event.by?.name ?? "Seed data"}</div>
          <time className="block text-muted" dateTime={event.at}>{absolute(event.at)}</time>
          {event.note && <p>{event.note}</p>}
        </li>)}
      </ol>
    </>}
  </section>;
}

type ListData = { reports: Report[] };

function FilterControls({ rows, filters, update }: {
  rows: Report[]; filters: Filters; update: (next: Filters) => void;
}) {
  return <div className="border-b border-border py-2">
    <label className="flex items-center justify-between">Time range
      <select value={filters.hours} onChange={e => update({ ...filters, hours: e.target.value as Filters["hours"] })}>
        {Object.entries(ranges).map(([hours, name]) =>
          <option key={hours} value={hours}>{name}</option>)}
      </select>
    </label>
    {facets.map(key => {
      const totals = counts(rows, filters, key);
      const selected = filters[key];
      return <details key={key}>
        <summary>{key[0].toUpperCase() + key.slice(1)}{selected.length > 0 && " (" + selected.length + ")"}</summary>
        {options[key].map(value => <label key={value} className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" checked={selected.includes(value)} onChange={e => update({
            ...filters, [key]: e.target.checked ? [...selected, value] : selected.filter(item => item !== value),
          })} />
          {optionLabel(value)} <span className="ml-auto text-muted">{totals.get(value) ?? 0}</span>
        </label>)}
      </details>;
    })}
  </div>;
}

function Panel() {
  const query = useSearchParams();
  const filters = readFilters(query);
  const { reportId, selectReport } = useSelectedReport();
  const [group, setGroup] = useState<keyof typeof groups>("none");
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const url = "/api/reports" + (filters.hours === "all" ? "" : "?hours=" + filters.hours);
  const { snapshot, failed, retry } = useReports<ListData>(url, true);
  const rows = snapshot?.data.reports;
  const matches = rows && filterReports(rows, filters);
  const active = filters.hours !== "168" || facets.some(key => filters[key].length);
  const update = (next: Filters) => replaceQuery(writeFilters(query, next));
  const clear = <button onClick={() => update(readFilters(new URLSearchParams()))}>Clear filters</button>;

  useEffect(() => {
    if (!reportId) trigger.current?.focus();
  }, [reportId]);

  return <div className={styles.panel}>
    <div className={styles.list} inert={!!reportId}>
      <div className="flex items-center justify-between gap-2">
        <button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide filters" : "Show filters"}</button>
        <label>Group by <select value={group} onChange={e => setGroup(e.target.value as keyof typeof groups)}>
          {Object.entries(groups).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-muted">
        <span>{matches ? reportSummary(matches.length, filters.hours) : ranges[filters.hours]}</span>
        {active && matches?.length !== 0 && clear}
      </div>
      {open && rows && snapshot && <FilterControls rows={rows} filters={filters} update={update} />}
      {failed && <Failure retry={retry} />}
      {!snapshot && !failed && <Skeleton />}
      {matches?.length === 0 && <div className="py-6">
        {active ? <><p>No reports match these filters</p>{clear}</> : "No reports in this time range"}
      </div>}
      {matches && snapshot && Array.from(groupReports(matches, group), ([name, items]) =>
        <section key={name}>
          {name && <h3 className="mt-3 bg-forest-50 p-2 font-semibold">{name} ({items.length})</h3>}
          <ul>{items.map(row => <li key={row.id}>
            <button className={styles.row} onClick={event => {
              trigger.current = event.currentTarget;
              selectReport(row.id);
            }}>
              <span className="block truncate font-semibold text-forest-900">{subject(row)}</span>
              <span className="block text-muted">{place(row.zone)}</span>
              <span className="mt-2 flex flex-wrap items-center justify-between gap-1">
                <Badges row={row} />
                <time className="text-xs text-muted" dateTime={row.reportedAt} title={absolute(row.reportedAt)}>
                  {relativeTime(row.reportedAt, snapshot.now)}
                </time>
              </span>
            </button>
          </li>)}</ul>
        </section>)}
    </div>
    {reportId && <Detail key={reportId} id={reportId} close={() => selectReport(null)} />}
  </div>;
}

export function ReportsPanel() {
  return <Suspense fallback={<Skeleton />}><Panel /></Suspense>;
}
