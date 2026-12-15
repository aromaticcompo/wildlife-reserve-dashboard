"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Map } from "maplibre-gl";
import { MapContext } from "./context";
import { REGION } from "./region";
import { mapTilerKey, satelliteStyle } from "./style";

interface Props {
  /** Overlay layers; they get the map through useMap(). */
  children?: ReactNode;
  /** Positioning for the map's box. Defaults to `relative`; must be positioned. */
  className?: string;
}

/** Full-size satellite map of the region. Fills its parent. */
export default function SatelliteMap({ children, className = "relative" }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = mapTilerKey();

  useEffect(() => {
    if (!key || !container.current) return;
    let cancelled = false;
    let instance: Map | undefined;

    import("maplibre-gl").then(({ Map, NavigationControl, ScaleControl, AttributionControl }) => {
      if (cancelled || !container.current) return;
      instance = new Map({
        container: container.current,
        style: satelliteStyle(key),
        bounds: REGION.bounds,
        fitBoundsOptions: { padding: 24 },
        maxBounds: REGION.maxBounds,
        minZoom: REGION.minZoom,
        maxZoom: REGION.maxZoom,
        // Flat, north-up map: no rotation or tilt.
        maxPitch: 0,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        attributionControl: false,
      });
      instance.touchZoomRotate.disableRotation();
      instance.keyboard.disableRotation();
      instance.addControl(new NavigationControl({ showCompass: false }), "top-right");
      instance.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");
      instance.addControl(new AttributionControl({ compact: false }), "bottom-right");

      instance.on("load", () => !cancelled && setMap(instance!));
      instance.on("error", (e) => {
        // A bad or blocked key shows up as a failed request for the tile list.
        const status = (e.error as { status?: number } | undefined)?.status;
        if (status === 401 || status === 403) setError("The satellite imagery key was refused. Check NEXT_PUBLIC_MAPTILER_KEY.");
      });
    }).catch(() => {
      if (!cancelled) setError("The satellite map could not start in this browser.");
    });

    return () => {
      cancelled = true;
      setMap(null);
      // React runs this parent cleanup before overlay children clean up their
      // layers, so remove the map only after they have had their turn.
      const doomed = instance;
      queueMicrotask(() => doomed?.remove());
    };
  }, [key]);

  const message = !key ? "Add NEXT_PUBLIC_MAPTILER_KEY to .env.local to show the satellite map." : error;

  return (
    <div className={`h-full w-full overflow-hidden bg-[#2e3a2f] ${className}`}>
      {/* MapLibre's stylesheet sets position: relative on the map element, so
          the element only fills; this wrapper does the positioning. */}
      <div className="absolute inset-0">
        <div ref={container} className="h-full w-full" role="region" aria-label="Satellite map of the region" />
      </div>
      {message && (
        <p role="status" className="absolute inset-x-4 top-4 border border-border bg-panel px-3 py-2 text-sm text-text">
          {message}
        </p>
      )}
      <MapContext value={map}>{children}</MapContext>
    </div>
  );
}
