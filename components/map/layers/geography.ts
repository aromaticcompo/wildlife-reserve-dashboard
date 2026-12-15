"use client";

import { useEffect } from "react";
import type { LayerSpecification } from "maplibre-gl";
import { reserve, villages, zones, type Kind } from "@/data/geo";
import { useMap } from "../context";

export const TOP_GEOGRAPHY_LAYER = "geo-village-labels";

const zoneNames = {
  residential: "Residential",
  farmland: "Farmland",
  "school-market": "School / market",
  "forest-edge": "Forest edge",
  water: "Water",
};

const labels = [...reserve.features, ...villages.features, ...zones.features]
  .map(({ properties: { kind, name, label, id } }) => ({
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: label },
    properties: {
      id,
      group: kind in zoneNames ? "zone" : kind === "village" ? "village" : "reserve",
      text: kind in zoneNames ? zoneNames[kind as keyof typeof zoneNames] : name,
    },
  }));

export function GeographyLayer() {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const css = getComputedStyle(map.getContainer());
    const color = (token: string) => css.getPropertyValue(`--color-${token}`).trim();
    const layers: LayerSpecification[] = [];
    const sources = { "geo-reserve": reserve, "geo-villages": villages, "geo-zones": zones };
    for (const [id, data] of Object.entries(sources)) {
      map.addSource(id, { type: "geojson", data, tolerance: 0 });
    }

    function fill(source: string, kind: Kind, token: string, opacity: number, minzoom = 0) {
      layers.push({
        id: `geo-${kind}-fill`, type: "fill", source, minzoom,
        filter: ["==", ["get", "kind"], kind],
        paint: { "fill-color": color(token), "fill-opacity": opacity },
      });
    }
    fill("geo-reserve", "core", "forest-900", 0.25);
    fill("geo-reserve", "buffer", "forest-400", 0.26);
    fill("geo-reserve", "corridor", "forest-200", 0.36);
    fill("geo-zones", "residential", "panel", 0.16, 13.5);
    fill("geo-zones", "school-market", "alert", 0.17, 13.5);
    fill("geo-zones", "forest-edge", "forest-500", 0.27, 13.5);
    fill("geo-zones", "water", "muted", 0.25, 13.5);
    fill("geo-zones", "farmland", "forest-200", 0.12, 13.5);
    for (const source of Object.keys(sources)) {
      layers.push({
        id: source + "-line", type: "line", source,
        minzoom: source === "geo-zones" ? 13.5 : 0,
        paint: { "line-color": color("forest-50"), "line-width": 1,
          "line-opacity": source === "geo-villages" ? 0.85 : 0.34 },
      });
    }

    map.addSource("geo-labels", { type: "geojson", data: { type: "FeatureCollection", features: labels } });
    const groups = [["zone", 14.5, 12], ["reserve", 0, 14], ["village", 11.5, 15]] as const;
    for (const [group, minzoom, size] of groups) {
      layers.push({
        id: group === "village" ? TOP_GEOGRAPHY_LAYER : `geo-${group}-labels`,
        source: "geo-labels", type: "symbol", minzoom,
        filter: ["==", ["get", "group"], group],
        layout: { "text-field": ["get", "text"], "text-font": ["Noto Sans Regular"],
          "text-variable-anchor": group === "zone" ? ["center", "top", "bottom"] : ["center"],
          "text-radial-offset": group === "zone" ? 1.8 : 0,
          "text-size": size, "text-padding": 5, "text-max-width": 16 },
        paint: { "text-color": color("panel"), "text-halo-color": color("forest-900"),
          "text-halo-width": 1.5 },
      });
    }
    for (const layer of layers) map.addLayer(layer);

    // MapLibre handles symbol collisions, but DOM controls are outside its index.
    let previous = "";
    const avoidControls = () => {
      const box = map.getContainer().getBoundingClientRect();
      const controls = Array.from(map.getContainer().querySelectorAll(".maplibregl-ctrl"),
        element => element.getBoundingClientRect());
      const hidden = labels.filter(({ geometry, properties }) => {
        const margin = properties.group === "zone" ? 45 : 17;
        const p = map.project(geometry.coordinates);
        const x = box.left + p.x, y = box.top + p.y;
        return controls.some(c => x > c.left - 75 && x < c.right + 75 &&
          y > c.top - margin && y < c.bottom + margin);
      }).map(f => f.properties.id);
      if (hidden.join() === previous) return;
      previous = hidden.join();
      for (const [group] of groups) {
        map.setFilter(`geo-${group}-labels`, ["all", ["==", ["get", "group"], group],
          ["!", ["in", ["get", "id"], ["literal", hidden]]]]);
      }
    };
    avoidControls();
    map.on("move", avoidControls);
    map.on("resize", avoidControls);
    return () => {
      map.off("move", avoidControls);
      map.off("resize", avoidControls);
      for (const { id } of layers.reverse()) {
        if (map.getLayer(id)) map.removeLayer(id);
      }
      for (const id of [...Object.keys(sources), "geo-labels"]) {
        if (map.getSource(id)) map.removeSource(id);
      }
    };
  }, [map]);
  return null;
}
