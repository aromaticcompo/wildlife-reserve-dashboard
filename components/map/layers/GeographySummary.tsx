"use client";

import { useEffect, useId } from "react";
import { reserve, VILLAGES } from "@/data/geo";
import { useMap } from "../context";

export function GeographySummary() {
  const map = useMap();
  const id = useId();
  useEffect(() => {
    if (!map) return;
    const canvas = map.getCanvas();
    const previous = canvas.getAttribute("aria-describedby");
    canvas.setAttribute("aria-describedby", previous ? `${previous} ${id}` : id);
    return () => {
      if (previous === null) canvas.removeAttribute("aria-describedby");
      else canvas.setAttribute("aria-describedby", previous);
    };
  }, [map, id]);

  const zones = reserve.features.filter(f => f.properties.kind !== "reserve");
  return (
    <p id={id} className="sr-only">
      Villages: {VILLAGES.map(v => v.name).join(", ")}.
      Each village has residential, school or market, farmland, forest edge and water zones.
      Reserve zones: {zones.map(f => f.properties.name).join(", ")}.
    </p>
  );
}
