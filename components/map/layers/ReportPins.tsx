"use client";

import { isPlacing } from "@/components/report-form/place";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import type { GeoJSONSource, IControl, Map, MapLayerMouseEvent } from "maplibre-gl";
import { REPORT_TYPES, SEVERITIES, type Report } from "@/lib/types";
import { filterReports, labels, readFilters, validReportId } from "@/components/reports/helpers";
import { useReports } from "@/components/reports/useReports";
import { replaceQuery } from "@/components/reports/useSelectedReport";
import { MapMessage } from "../SatelliteMap";
import { useMap } from "../context";
import type { LngLat } from "../region";
import { reportHref } from "./villagePopup";
import {
  CLUSTERS, CLUSTER_MAX_ZOOM, CLUSTER_RADIUS, COUNT, OUTLINE, PINS, PIN_RADIUS,
  REPORT_HIT_LAYERS, RING, SELECTION, pinFeatures, revealTarget,
} from "./reports";

function pinColor(type: Report["type"]) {
  return "--color-pin-" + type.replace("_", "-");
}

function addLayers(map: Map) {
  const css = getComputedStyle(map.getContainer());
  const color = (name: string) => css.getPropertyValue(name).trim();
  const forest = color("--color-forest-900");
  const panel = color("--color-panel");
  map.addSource(PINS, {
    type: "geojson", data: pinFeatures([]), cluster: true,
    clusterRadius: CLUSTER_RADIUS, clusterMaxZoom: CLUSTER_MAX_ZOOM,
  });
  map.addSource(SELECTION, { type: "geojson", data: pinFeatures([]) });
  map.addLayer({
    id: CLUSTERS, source: PINS, type: "circle", filter: ["has", "point_count"],
    paint: {
      "circle-color": forest, "circle-stroke-color": panel, "circle-stroke-width": 1.5,
      "circle-radius": ["step", ["get", "point_count"], 14, 10, 18, 30, 22],
    },
  });
  map.addLayer({
    id: COUNT, source: PINS, type: "symbol", filter: ["has", "point_count"],
    layout: {
      "text-field": "{point_count}", "text-font": ["Noto Sans Regular"],
      "text-size": 12, "text-allow-overlap": true, "text-ignore-placement": true,
    },
    paint: { "text-color": panel },
  });
  map.addLayer({
    id: PINS, source: PINS, type: "circle", filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": ["match", ["get", "type"],
        "sighting", color(pinColor("sighting")), "conflict", color(pinColor("conflict")),
        "crop_damage", color(pinColor("crop_damage")), "disaster", color(pinColor("disaster")), forest],
      "circle-radius": ["get", "radius"], "circle-stroke-width": 1, "circle-stroke-color": forest,
    },
  });
  for (const [id, offset, width, stroke] of [[RING, 4, 2.5, panel], [OUTLINE, 6, 1, forest]] as const) {
    map.addLayer({
      id, source: SELECTION, type: "circle",
      paint: {
        "circle-radius": ["+", ["get", "radius"], offset], "circle-opacity": 0,
        "circle-stroke-width": width, "circle-stroke-color": stroke, "circle-stroke-opacity": 1,
      },
    });
  }
}

function move(map: Map, target: { center: LngLat; zoom: number }) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) map.jumpTo(target);
  else map.easeTo(target);
}

export function ReportPins({ staff }: { staff: boolean }) {
  const map = useMap();
  return map ? <Pins map={map} staff={staff} /> : null;
}

type Draw = { map: Map; status: "drawn" } | { map: Map; status: "error"; now: number | undefined };

function drawStatus(draw: Draw | null, map: Map, now: number | undefined) {
  if (draw?.map !== map) return null;
  return draw.status === "drawn" || draw.now === now ? draw.status : null;
}

function Pins({ map, staff }: { map: Map; staff: boolean }) {
  const search = useSearchParams();
  const selected = validReportId(search.get("report"));
  const { snapshot, failed, retry } = useReports<{ reports: Report[] }>("/api/reports", true);
  const [draw, setDraw] = useState<Draw | null>(null);
  const now = snapshot?.now;
  const status = drawStatus(draw, map, now);
  const followed = useRef<string | null>(null);

  useEffect(() => {
    const errors = map.on("error", event => {
      if ("sourceId" in event && event.sourceId === PINS) {
        setDraw(previous => drawStatus(previous, map, now) ? previous : { map, status: "error", now });
      }
    });
    return () => errors.unsubscribe();
  }, [map, now]);

  // Add pins above GeographyLayer's labels before listeners and data need the sources.
  useEffect(() => {
    addLayers(map);
  }, [map]);

  useEffect(() => {
    window.addEventListener("report-saved", retry);
    return () => window.removeEventListener("report-saved", retry);
  }, [retry]);

  useLayoutEffect(() => {
    return () => {
      for (const id of [OUTLINE, RING, PINS, COUNT, CLUSTERS]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      for (const id of [SELECTION, PINS]) {
        if (map.getSource(id)) map.removeSource(id);
      }
    };
  }, [map]);

  useEffect(() => {
    const source = map.getSource<GeoJSONSource>(PINS)!;
    const canvas = map.getCanvas();
    const enter = () => { canvas.style.cursor = "pointer"; };
    const leave = () => { canvas.style.cursor = ""; };
    let active = true;
    const click = async (event: MapLayerMouseEvent) => {
      if (isPlacing(staff)) return;
      const feature = event.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      if (feature.layer.id === PINS) {
        const id = feature.properties.id;
        followed.current = id;
        replaceQuery(reportHref(window.location.search, id));
        return;
      }
      const [lng, lat] = feature.geometry.coordinates;
      try {
        const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id);
        if (active && !isPlacing(staff) && map.getSource(PINS) === source) move(map, { center: [lng, lat], zoom });
      } catch {
        // A poll may have replaced the cluster before the worker responded.
      }
    };
    map.on("click", REPORT_HIT_LAYERS, click);
    map.on("mouseenter", REPORT_HIT_LAYERS, enter);
    map.on("mouseleave", REPORT_HIT_LAYERS, leave);
    return () => {
      active = false;
      map.off("click", REPORT_HIT_LAYERS, click);
      map.off("mouseenter", REPORT_HIT_LAYERS, enter);
      map.off("mouseleave", REPORT_HIT_LAYERS, leave);
      leave();
    };
  }, [map, staff]);

  useEffect(() => {
    if (!snapshot) return;
    const rows = filterReports(snapshot.data.reports, readFilters(search), snapshot.now);
    const report = snapshot.data.reports.find(row => row.id === selected);
    map.getSource<GeoJSONSource>(PINS)?.setData(pinFeatures(rows, report));
    map.getSource<GeoJSONSource>(SELECTION)?.setData(pinFeatures(report ? [report] : []));
    if (!report) {
      followed.current = null;
      return;
    }
    if (followed.current === selected) return;
    const center: LngLat = [report.lng, report.lat];
    const { x, y } = map.project(center);
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const target = revealTarget(center, { x, y, width, height }, map.getZoom());
    if (target) move(map, target);
    followed.current = selected;
  }, [map, search, selected, snapshot]);

  useEffect(() => {
    if (!snapshot || status) return;
    function onRender() {
      if (map.isSourceLoaded(PINS)) {
        // MapLibre can report a failed source as loaded on the next render.
        setDraw(previous => drawStatus(previous, map, now) ? previous : { map, status: "drawn" });
      }
    }
    map.on("render", onRender);
    return () => { map.off("render", onRender); };
  }, [map, now, snapshot, status]);

  return <>
    <Legend map={map} />
    <MapMessage>
      {status === "error" ? "Report pins could not be drawn." : failed && !snapshot ? <>
        Report pins could not load.{" "}
        <button type="button" onClick={retry} className="font-semibold text-forest-800 underline min-h-11">Retry</button>
      </> : status === "drawn" ? null : "Loading reports…"}
    </MapMessage>
  </>;
}

function Legend({ map }: { map: Map }) {
  const [open, setOpen] = useState(false);
  const [container] = useState(() => {
    const element = document.createElement("div");
    element.className = "maplibregl-ctrl";
    return element;
  });
  useEffect(() => {
    const control: IControl = {
      onAdd: () => container,
      onRemove: () => container.remove(),
    };
    map.addControl(control, "top-left");
    return () => { map.removeControl(control); };
  }, [container, map]);

  useEffect(() => {
    map.resize();
  }, [map, open]);

  return createPortal(
    <div className="border border-rule border-t-4 border-t-forest-900 bg-panel text-[13px] text-text">
      <button type="button" aria-expanded={open} aria-controls="report-legend"
        className="h-11 px-3 font-semibold text-forest-900 map-focus sm:hidden"
        onClick={() => setOpen(value => !value)}>Legend</button>
      <div id="report-legend" className={`space-y-1 px-3 pt-2 pb-3 ${open ? "" : "hidden sm:block"}`}>
        <h3 className="pb-1 text-sm font-bold text-forest-900 max-sm:hidden">Key</h3>
        {REPORT_TYPES.map(type => (
          <div key={type} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-3 rounded-full border border-forest-900"
              style={{ backgroundColor: `var(${pinColor(type)})` }} />
            {labels[type]}
          </div>
        ))}
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="size-3 border-2 border-dashed border-alert"
            style={{ backgroundColor: "color-mix(in srgb, var(--color-alert) 22%, transparent)" }} />
          Disaster zone
        </div>
        <div className="flex items-center gap-1 text-muted">
          {SEVERITIES.map(level => (
            <span key={level} aria-hidden="true" className="rounded-full bg-forest-900"
              style={{ width: PIN_RADIUS[level] * 2, height: PIN_RADIUS[level] * 2 }} />
          ))}
          Size: low to critical
        </div>
      </div>
    </div>, container,
  );
}
