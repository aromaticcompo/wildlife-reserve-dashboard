"use client";

import { useEffect, useLayoutEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { GeoJSONSource, Map, MapMouseEvent } from "maplibre-gl";
import { useMap } from "../map/context";
import { replaceQuery } from "../reports/useSelectedReport";
import { pointHref, readPoint } from "./place";

const source = "report-placement";

export function PlacePicker() {
  const map = useMap();
  return map ? <Picker map={map} /> : null;
}

function Picker({ map }: { map: Map }) {
  const query = useSearchParams();
  const active = query.get("log") === "1";

  useLayoutEffect(() => {
    if (!active) return;
    return () => {
      for (const id of [source, source + "-outer"]) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      if (map.getSource(source)) map.removeSource(source);
    };
  }, [map, active]);

  useEffect(() => {
    if (!active) return;
    const canvas = map.getCanvas();
    canvas.classList.add("cursor-crosshair!");
    const click = ({ lngLat }: MapMouseEvent) =>
      replaceQuery(pointHref(window.location.search, [lngLat.lng, lngLat.lat]));
    map.on("click", click);
    const css = getComputedStyle(map.getContainer());
    map.addSource(source, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    for (const [id, radius, width, color] of [
      [source, 7, 2.5, "--color-panel"], [source + "-outer", 9.5, 1, "--color-forest-900"],
    ] as const) {
      map.addLayer({ id, source, type: "circle", paint: {
        "circle-radius": radius, "circle-opacity": 0, "circle-stroke-opacity": 1,
        "circle-stroke-width": width, "circle-stroke-color": css.getPropertyValue(color).trim(),
      } });
    }
    return () => {
      canvas.classList.remove("cursor-crosshair!");
      map.off("click", click);
    };
  }, [map, active]);

  useEffect(() => {
    if (!active) return;
    const point = readPoint(query);
    map.getSource<GeoJSONSource>(source)?.setData({
      type: "FeatureCollection", features: point ? [{
        type: "Feature", properties: {}, geometry: { type: "Point", coordinates: point },
      }] : [],
    });
  }, [map, active, query]);
  return null;
}
