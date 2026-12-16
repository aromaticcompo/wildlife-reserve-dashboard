"use client";

import { CropSummary } from "@/components/crops/CropSummary";
import { cropSummary } from "@/components/crops/cropSummary";
import { isPlacing } from "@/components/report-form/place";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Map, MapLayerMouseEvent, MapMouseEvent } from "maplibre-gl";
import { VILLAGES } from "@/data/geo";
import type { Report } from "@/lib/types";
import { labels, place, ranges, readFilters, relativeTime, subject } from "@/components/reports/helpers";
import { useReports } from "@/components/reports/useReports";
import { replaceQuery } from "@/components/reports/useSelectedReport";
import { useMap } from "../context";
import { TOP_GEOGRAPHY_LAYER } from "./geography";
import { REPORT_HIT_LAYERS } from "./reports";
import { popupMaxHeight, popupPlacement, reportHref, villageHref, villageSummary } from "./villagePopup";

export const HOVER_DELAY = 500;

const layer = "village-hit-areas";
const linkStyle = "block min-h-11 border-t border-border px-3 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest-900";

export function VillagePopup({ staff }: { staff: boolean }) {
  const map = useMap();
  const search = useSearchParams();
  // Unmounting clears the dwell timer and dismisses any open popup.
  if (isPlacing(staff, search.toString())) return null;
  return map ? <VillageControls map={map} staff={staff} /> : null;
}

function positions(map: Map) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  return { width, height, points: VILLAGES.map(v => map.project(v.label)) };
}

function labelVisible(id: string | null, view: ReturnType<typeof positions>) {
  const point = view.points[VILLAGES.findIndex(v => v.id === id)];
  return point && point.x >= 0 && point.x <= view.width && point.y >= 0 && point.y <= view.height;
}

function VillageControls({ map, staff }: { map: Map; staff: boolean }) {
  const search = useSearchParams();
  const { hours } = readFilters(search);
  const { snapshot, failed } = useReports<{ reports: Report[] }>("/api/reports", true);
  const [active, setActive] = useState<string | null>(null);
  const [view, setView] = useState(() => positions(map));
  const activeId = useRef(active);
  const dwell = useRef<number | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const dialog = useRef<HTMLDivElement>(null);

  const hovered = useRef<string | null>(null);
  const [popupHeight, setPopupHeight] = useState(0);
  const [labelWidth, setLabelWidth] = useState(0);

  useLayoutEffect(() => {
    activeId.current = active;
    const element = dialog.current;
    if (!element) return;
    const button = element.previousElementSibling as HTMLButtonElement;
    const measure = () => {
      setPopupHeight(element.offsetHeight);
      setLabelWidth(button.offsetWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(button);
    return () => observer.disconnect();
  }, [active]);

  function cancelDwell() {
    window.clearTimeout(dwell.current);
  }

  function cancelClose() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }

  const leave = useCallback(() => {
    if (timer.current !== undefined) return;
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (!dialog.current?.parentElement?.matches(":hover, :focus-within")) setActive(null);
    }, 200);
  }, []);

  // Remove the dependent layer before GeographyLayer's passive source cleanup.
  useLayoutEffect(() => () => {
    if (map.getLayer(layer)) map.removeLayer(layer);
  }, [map]);

  useEffect(() => {
    if (!map.getSource("geo-villages")) return;
    map.addLayer({
      id: layer, type: "fill", source: "geo-villages",
      filter: ["==", ["get", "kind"], "village"],
      paint: { "fill-opacity": 0 },
    }, TOP_GEOGRAPHY_LAYER);

    const canvas = map.getCanvas();
    let currentView = positions(map);
    const update = () => {
      const next = positions(map);
      currentView = next;
      setView(next);
      setActive(id => labelVisible(id, next) ? id : null);
    };
    const hitsReport = (event: MapMouseEvent) => {
      const layers = REPORT_HIT_LAYERS.filter(id => map.getLayer(id));
      return layers.length > 0 && map.queryRenderedFeatures(event.point, { layers }).length > 0;
    };
    const show = (event: MapLayerMouseEvent) => {
      cancelDwell();
      if (isPlacing(staff) || hitsReport(event)) {
        // A pin inside a village: let a hover popup close so it doesn't cover the pins.
        if (event.type === "mousemove") {
          hovered.current = null;
          if (activeId.current) leave();
        }
        return;
      }
      const id = event.features?.[0]?.properties.id;
      if (event.type === "mousemove") {
        hovered.current = id;
        if (activeId.current === id) cancelClose();
        else if (activeId.current) leave();
        if (dialog.current?.contains(document.activeElement)) return;
      }
      if (!labelVisible(id, currentView)) return;
      canvas.style.cursor = "pointer";
      if (event.type === "mousemove") {
        if (activeId.current === id) return;
        dwell.current = window.setTimeout(() => {
          if (isPlacing(staff) || !labelVisible(id, currentView) || dialog.current?.contains(document.activeElement)) return;
          cancelClose();
          setActive(id);
        }, HOVER_DELAY);
        return;
      }
      cancelClose();
      setActive(id);
    };
    const exit = () => {
      cancelDwell();
      hovered.current = null;
      canvas.style.cursor = "";
      leave();
    };
    const outside = (event: MapMouseEvent) => {
      cancelDwell();
      if (isPlacing(staff) || hitsReport(event)) return;
      if (!map.queryRenderedFeatures(event.point, { layers: [layer] }).length) setActive(null);
    };
    map.on("move", update);
    // A still mouse over a moving map has not chosen anything.
    map.on("movestart", cancelDwell);
    map.on("resize", update);
    map.on("mousemove", layer, show);
    map.on("mouseleave", layer, exit);
    map.on("click", layer, show);
    map.on("click", outside);
    return () => {
      cancelDwell();
      cancelClose();
      canvas.style.cursor = "";
      map.off("move", update);
      map.off("movestart", cancelDwell);
      map.off("resize", update);
      map.off("mousemove", layer, show);
      map.off("mouseleave", layer, exit);
      map.off("click", layer, show);
      map.off("click", outside);
      if (map.getLayer(layer)) map.removeLayer(layer);
    };
  }, [map, leave, staff]);

  const summary = active && snapshot ? villageSummary(snapshot.data.reports, active, hours, snapshot.now) : null;
  const damage = active && snapshot && !failed ? cropSummary(snapshot.data.reports, active, hours, snapshot.now) : null;
  const period = hours === "all" ? "across all time" : `in the last ${ranges[hours]}`;

  return VILLAGES.map(({ id, name, label }, index) => {
    const { x, y } = view.points[index];
    const expanded = id === active;
    const placement = expanded && popupPlacement(
      { x, y }, view.points.filter((_, i) => i !== index), { width: 280, height: popupHeight }, view, labelWidth,
    );
    const popupId = `reports-${id}`;

    return (
      <div key={id}
        onFocus={() => { if (expanded) cancelClose(); }}
        onBlur={event => {
          const wrapper = event.currentTarget;
          if (expanded && !wrapper.contains(event.relatedTarget) && hovered.current !== id && !wrapper.matches(":hover")) {
            leave();
          }
        }}
        onKeyDown={event => {
          if (expanded && event.key === "Escape") {
            cancelDwell();
            event.stopPropagation();
            // React and ReportsPanel both listen on document, so stop the later native listener too.
            event.nativeEvent.stopImmediatePropagation();
            setActive(null);
            event.currentTarget.querySelector("button")?.focus({ preventScroll: true });
          }
        }}
      >
        <button
          type="button"
          aria-label={`Show reports for ${name}`}
          aria-expanded={expanded}
          aria-controls={expanded ? popupId : undefined}
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 bg-forest-900 px-2 py-1 text-sm whitespace-nowrap text-panel opacity-0 focus:opacity-100 focus:outline-2 focus:outline-panel"
          style={{ left: x, top: y }}
          onFocus={() => {
            if (x < 70 || x > view.width - 70 || y < 20 || y > view.height - 20) {
              map.jumpTo({ center: label });
            }
          }}
          onClick={() => {
            if (isPlacing(staff)) return;
            cancelDwell();
            cancelClose();
            setActive(id);
          }}
        >{name}</button>
        {placement && (
          <div
            ref={dialog}
            id={popupId}
            role="dialog"
            aria-labelledby={`${popupId}-title`}
            onMouseEnter={cancelClose}
            onMouseLeave={leave}
            className="absolute z-20 w-[280px] max-w-[calc(100%-16px)] overflow-y-auto border border-rule border-t-4 border-t-forest-900 bg-panel text-sm break-words text-text"
            style={{
              left: placement.left,
              top: placement.top,
              maxHeight: popupMaxHeight({ x, y }, 280, view, labelWidth),
            }}
          >
            <h3 id={`${popupId}-title`} className="px-3 pt-2.5 font-bold text-[1.05rem] text-forest-900">{name}</h3>
            <p className="px-3 pb-2 text-muted">
              {failed ? "Reports could not load" : !summary ? "Loading reports" :
                `${summary.open || "No"} open ${summary.open === 1 ? "report" : "reports"} ${period}`}
            </p>
            {damage && <CropSummary summary={damage} />}
            {!failed && summary && snapshot && (
              summary.latest.length === 0 ? <p className="px-3 pb-2">No reports in this range</p> :
              summary.latest.map(report => {
                const query = reportHref(search, report.id);
                return (
                  <a key={report.id} href={`?${query}`} className={linkStyle}
                    onClick={event => {
                      event.preventDefault();
                      replaceQuery(query);
                    }}>
                    <span className="block font-medium text-forest-900">{subject(report)}</span>
                    <span className="block text-muted">{place(report.zone)}</span>
                    <span className={report.severity === "critical" ? "text-alert" : undefined}>
                      {labels[report.severity]}
                    </span>, {labels[report.status]}{" "}
                    <time className="text-muted" dateTime={report.reportedAt}
                      title={new Date(report.reportedAt).toLocaleString()}>
                      {relativeTime(report.reportedAt, snapshot.now)}
                    </time>
                  </a>
                );
              })
            )}
            <a className={`${linkStyle} font-medium text-forest-900 underline`} href={`?${villageHref(search, id)}`}
              onClick={event => {
                event.preventDefault();
                replaceQuery(villageHref(search, id));
              }}>Show in reports</a>
          </div>
        )}
      </div>
    );
  });
}
