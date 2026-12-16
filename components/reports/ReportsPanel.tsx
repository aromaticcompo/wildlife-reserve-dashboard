"use client";

import { ReportForm } from "../report-form/ReportForm";
import { logHref } from "../report-form/place";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SpeciesIcon } from "../species/SpeciesIcon";
import type { Species, Report, ReportWithEvents, StaffRef } from "@/lib/types";
import { StatusButtons } from "./StatusButtons";
import {
  coordinates, counts, facets, filterReports, groupReports, groups, labels, optionLabel, options,
  place, reportSummary, ranges, readFilters, relativeTime, rowLabel, subject, applyFilterChange, rangeCounts, type FilterChange, type Filters,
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
    <span data-severity={row.severity} className={styles.severity}>{labels[row.severity]}</span>{" "}
    <span className="rounded bg-sand-100 px-2 py-1 text-forest-800">{labels[row.status]}</span>
  </span>;
}

function absolute(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function Detail({ staff, id, close }: { staff: StaffRef | null; id: string; close: () => void }) {
  const { snapshot, failed, notFound, retry } = useReports<{ report: ReportWithEvents }>("/api/reports/" + encodeURIComponent(id));
  const row = snapshot?.data.report;
  const section = useRef<HTMLElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const ready = Boolean(row || notFound || failed);
  const handledInitialScroll = useRef(false);
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!ready || handledInitialScroll.current) return;
    handledInitialScroll.current = true;
    if (window.matchMedia("(max-width: 47.99rem)").matches) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      section.current?.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
    }
  }, [ready]);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [close]);

  return <section ref={section} className={styles.detail} aria-label="Report details">
    <button ref={back} onClick={close}>Back to reports</button>
    {notFound ? <p role="alert">Report not found</p> : failed ? <Failure retry={retry} /> : !row ? <Skeleton /> : <>
      <p className="mt-3 text-muted">{labels[row.type]}</p>
      <h3 className="mb-1 text-lg font-semibold">{row.species && <><SpeciesIcon species={row.species} /> </>}{subject(row)}</h3>
      <p className="mb-3">{place(row.zone)}</p>
      <Badges row={row} />
      {staff && <StatusButtons id={id} status={row.status} retry={retry} />}
      <p className="my-4 whitespace-pre-wrap">{row.summary}</p>
      <dl>
        {row.areaAcres !== null && <><dt>Area damaged</dt><dd>{row.areaAcres} acres</dd></>}
        {row.affectedZones.length > 0 && <><dt>Affected zones</dt><dd>{row.affectedZones.map(place).join(", ")}</dd></>}
        <dt>Coordinates</dt><dd>{coordinates(row.lat, row.lng)}</dd>
        <dt>Source</dt><dd>{labels[row.source]}</dd>
        <dt>Logged by</dt><dd>{row.createdBy?.name ?? "Demo data"}</dd>
        <dt>Reported</dt><dd>{absolute(row.reportedAt)}</dd>
        <dt>Updated</dt><dd>{absolute(row.updatedAt)}</dd>
      </dl>
      <h4 className="mt-5 mb-3 font-semibold">Status timeline</h4>
      <ol className="border-l border-rule pl-3">
        {row.events.map(event => <li key={event.id} className="mb-4">
          <strong>{labels[event.status]}</strong>
          <div>{event.by?.name ?? "Demo data"}</div>
          <time className="block text-muted" dateTime={event.at}>{absolute(event.at)}</time>
          {event.note && <p>{event.note}</p>}
        </li>)}
      </ol>
    </>}
  </section>;
}

type ListData = { reports: Report[] };

function FilterControls({ snapshot, filters, update }: {
  snapshot?: { data: ListData; now: number }; filters: Filters; update: (change: FilterChange) => void;
}) {
  const times = snapshot && rangeCounts(snapshot.data.reports, filters, snapshot.now);
  return <div className="border-b border-border py-2">
    <label className="flex items-center justify-between">Time range
      <select value={filters.hours} onChange={e => update({ key: "hours", value: e.target.value as Filters["hours"] })}>
        {Object.entries(ranges).map(([hours, name]) =>
          <option key={hours} value={hours}>{name} ({times?.[hours] ?? "unavailable"})</option>)}
      </select>
    </label>
    {facets.map(key => {
      const totals = snapshot && counts(snapshot.data.reports, filters, key, snapshot.now);
      const selected = filters[key];
      return <details key={key}>
        <summary>{key[0].toUpperCase() + key.slice(1)}{selected.length > 0 && " (" + selected.length + ")"}</summary>
        {options[key].map(value => <label key={value} className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" checked={selected.includes(value)} onChange={e => update({
            key, value, checked: e.target.checked,
          })} />
          {key === "species" && <SpeciesIcon species={value as Species} />}
          {optionLabel(value)} <span className="ml-auto text-muted">{totals ? totals.get(value) ?? 0 : "unavailable"}</span>
        </label>)}
      </details>;
    })}
  </div>;
}

function Panel({ staff }: { staff: StaffRef | null }) {
  const query = useSearchParams();
  const filters = readFilters(query);
  const { reportId, selectReport } = useSelectedReport();
  const [group, setGroup] = useState<keyof typeof groups>("none");
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const { snapshot, failed, retry } = useReports<ListData>("/api/reports", true);
  const matches = snapshot && filterReports(snapshot.data.reports, filters, snapshot.now);
  const hasFacets = facets.some(key => filters[key].length);
  const active = filters.hours !== "168" || hasFacets;
  const update = (change: FilterChange) => replaceQuery(applyFilterChange(window.location.search, change));
  const clear = <button onClick={() => update({ key: "clear" })}>Clear filters</button>;

  useEffect(() => {
    if (!reportId && wasOpen.current) {
      const target = trigger.current?.isConnected ? trigger.current : toggle.current;
      (target ?? document.getElementById("reports-heading"))?.focus();
      trigger.current = null;
    }
    wasOpen.current = !!reportId;
  }, [reportId]);

  const logging = !!staff && query.get("log") === "1";
  const logButton = useRef<HTMLButtonElement>(null);
  const wasLogging = useRef(false);
  useEffect(() => {
    if (wasLogging.current && !logging && !reportId) logButton.current?.focus();
    wasLogging.current = logging;
  }, [logging, reportId]);

  if (logging) return <div className={styles.panel}><div className={styles.list}><ReportForm onSaved={retry} /></div></div>;

  return <div className={styles.panel}>
    <div className={styles.list} inert={!!reportId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {staff && <button className="min-h-11!" ref={logButton} onClick={() => replaceQuery(logHref(window.location.search))}>Log a report</button>}
        <button ref={toggle} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide filters" : "Show filters"}</button>
        <label>Group by <select value={group} onChange={e => setGroup(e.target.value as keyof typeof groups)}>
          {Object.entries(groups).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-muted">
        <span role="status" aria-atomic="true">{matches ? reportSummary(matches.length, filters.hours) : null}</span>
        {active && matches?.length !== 0 && clear}
      </div>
      {open && <FilterControls snapshot={snapshot} filters={filters} update={update} />}
      {failed && <Failure retry={retry} />}
      {!snapshot && !failed && <Skeleton />}
      {matches?.length === 0 && <div className="py-6">
        {!active ? <>
          <p>No reports in the last 7 days</p>
          <button onClick={() => update({ key: "hours", value: "all" })}>Show all time</button>
        </> : filters.hours === "all" && !hasFacets ? <p>No reports yet</p> : <>
          <p>No reports match these filters</p>
          {clear}
        </>}
      </div>}
      {matches && snapshot && Array.from(groupReports(matches, group), ([name, items]) =>
        <section key={name}>
          {name && <h3 className="mt-3 bg-sand-200 p-2 font-semibold">{name} ({items.length})</h3>}
          <ul>{items.map(row => <li key={row.id}>
            <button className={styles.row} data-type={row.type} aria-label={rowLabel(row, snapshot.now)} onClick={event => {
              trigger.current = event.currentTarget;
              selectReport(row.id);
            }}>
              <span className="block truncate font-semibold text-forest-900">{row.species && <><SpeciesIcon species={row.species} /> </>}{subject(row)}</span>{" "}
              <span className="block text-muted">{place(row.zone)}</span>{" "}
              <span className="mt-2 flex flex-wrap items-center justify-between gap-1">
                <Badges row={row} />{" "}
                <time className="text-xs text-muted" dateTime={row.reportedAt} title={absolute(row.reportedAt)}>
                  {relativeTime(row.reportedAt, snapshot.now)}
                </time>
              </span>
            </button>
          </li>)}</ul>
        </section>)}
    </div>
    {reportId && <Detail staff={staff} key={reportId} id={reportId} close={() => selectReport(null)} />}
  </div>;
}

export function ReportsPanel({ staff }: { staff: StaffRef | null }) {
  return <Suspense fallback={<Skeleton />}><Panel staff={staff} /></Suspense>;
}
