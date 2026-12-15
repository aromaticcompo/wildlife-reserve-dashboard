"use client";

import { createContext, useContext } from "react";
import type { Map } from "maplibre-gl";

/** The live map, or null until its style has loaded. */
export const MapContext = createContext<Map | null>(null);

/**
 * For overlay layers in `components/map/layers/`: render them as children of
 * <SatelliteMap>, and add sources and layers once this returns a map.
 */
export function useMap(): Map | null {
  return useContext(MapContext);
}
