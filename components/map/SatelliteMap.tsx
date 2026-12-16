"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { createPortal } from "react-dom";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Map } from "maplibre-gl";
import { MapContext } from "./context";
import { effectiveMinZoom, REGION } from "./region";
import { mapTilerKey, satelliteStyle } from "./style";

export const MapMessages = createContext<HTMLDivElement | null>(null);
const messageClass = "pointer-events-auto max-w-sm break-words border border-border bg-panel px-3 py-2 text-sm text-text empty:sr-only";

export function MapMessage({ children }: { children: ReactNode }) {
  const stack = useContext(MapMessages);
  return stack && createPortal(<MessageStatus>{children}</MessageStatus>, stack);
}

function MessageStatus({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return <p role="status" className={messageClass}>{mounted ? children : null}</p>;
}

interface Props {
  /** Overlay layers; they get the map through useMap(). */
  children?: ReactNode;
  /** Positioning for the map's box. Defaults to `relative`; must be positioned. */
  className?: string;
}

/** Full-size satellite map of the region. Fills its parent. */
export default function SatelliteMap({ children, className = "relative" }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [stack, setStack] = useState<HTMLDivElement | null>(null);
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
        locale: { "Map.Title": "Satellite map of the region" },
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

      const current = instance;
      const updateMinZoom = () => {
        if (cancelled) return;
        const canvas = current.getCanvas();
        const minimum = effectiveMinZoom(REGION.maxBounds, canvas.clientWidth, canvas.clientHeight);
        const zoom = current.getZoom();
        const wasAtMinimum = zoom === current.getMinZoom();
        current.setMinZoom(minimum);
        // Resizing can change the button state without changing zoom.
        if (zoom === current.getZoom() && wasAtMinimum !== (zoom === minimum)) {
          current.fire("zoom");
        }
      };
      current.on("resize", updateMinZoom);
      current.on("load", () => {
        if (cancelled) return;
        updateMinZoom();
        setMap(current);
      });

      const KEY_REFUSED = "The satellite imagery key was refused. Check NEXT_PUBLIC_MAPTILER_KEY.";
      const UNAVAILABLE = "Satellite imagery is unavailable right now. Try again later.";
      let hasImagery = false;
      current.on("sourcedata", (e) => {
        // TileJSON metadata can arrive before any raster tile succeeds.
        if (cancelled || hasImagery || e.sourceId !== "satellite" || e.tile?.state !== "loaded") return;
        hasImagery = true;
        // Imagery arriving only clears the "unavailable" message; a refused key stays visible.
        setError((previous) => (previous === UNAVAILABLE ? null : previous));
      });
      current.on("error", (e) => {
        if (cancelled || !("sourceId" in e) || e.sourceId !== "satellite") return;
        const status = (e.error as { status?: number } | undefined)?.status;
        // A refused key always wins, even after some (possibly cached) imagery loaded.
        if (status === 401 || status === 403) setError(KEY_REFUSED);
        // One failed tile after imagery has loaded is not worth a permanent message.
        else if (!hasImagery) setError((previous) => previous ?? UNAVAILABLE);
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

  const message = !key ? "Add NEXT_PUBLIC_MAPTILER_KEY to .env.local to show the satellite map." : error ?? (map ? null : "Loading map…");

  return (
    <div className={`h-full w-full overflow-hidden bg-[#2e3a2f] ${className}`}>
      {/* MapLibre's stylesheet sets position: relative on the map element, so
          the element only fills; this wrapper does the positioning. */}
      <div className="absolute inset-0">
        <div ref={container} className="h-full w-full" />
      </div>
      <div ref={setStack} className="absolute left-3 right-3 bottom-10 z-1 max-h-[max(4.5rem,calc(100%-14rem))] overflow-y-auto flex flex-col items-start gap-2 pointer-events-none">
        <p role="status" className={messageClass}>{message}</p>
      </div>
      <MapMessages value={stack}>
        <MapContext value={map}>{children}</MapContext>
      </MapMessages>
    </div>
  );
}
