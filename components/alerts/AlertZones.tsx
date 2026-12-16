"use client";

import { useEffect, useLayoutEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { GeoJSONSource } from "maplibre-gl";
import { useMap } from "@/components/map/context";
import { ALERT_FILL, ALERT_LINE, ALERT_ZONES, alertZones } from "@/components/map/layers/alerts";
import { readFilters } from "@/components/reports/helpers";
import { useReports } from "@/components/reports/useReports";
import type { Report } from "@/lib/types";

export function AlertZones() {
  const map = useMap();
  const hours = readFilters(useSearchParams()).hours;
  const { snapshot, retry } = useReports<{ reports: Report[] }>("/api/reports", true);

  useEffect(() => {
    window.addEventListener("report-saved", retry);
    return () => window.removeEventListener("report-saved", retry);
  }, [retry]);

  useEffect(() => {
    if (!map) return;
    const color = getComputedStyle(map.getContainer()).getPropertyValue("--color-alert").trim();
    map.addSource(ALERT_ZONES, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
      id: ALERT_FILL, source: ALERT_ZONES, type: "fill",
      paint: { "fill-color": color, "fill-opacity": 0.22 },
    }, "geo-zone-labels");
    map.addLayer({
      id: ALERT_LINE, source: ALERT_ZONES, type: "line",
      paint: { "line-color": color, "line-width": 2, "line-dasharray": [2, 1.5] },
    }, "geo-zone-labels");
  }, [map]);

  useLayoutEffect(() => {
    if (!map) return;
    return () => {
      for (const id of [ALERT_LINE, ALERT_FILL]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      if (map.getSource(ALERT_ZONES)) map.removeSource(ALERT_ZONES);
    };
  }, [map]);

  useEffect(() => {
    if (!map || !snapshot) return;
    map.getSource<GeoJSONSource>(ALERT_ZONES)?.setData(alertZones(snapshot.data.reports, hours, snapshot.now));
  }, [map, hours, snapshot]);

  return null;
}
