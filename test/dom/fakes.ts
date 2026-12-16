import type { TestContext } from "node:test";
import { setImmediate as yieldTurn } from "node:timers/promises";
import { act } from "@testing-library/react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useMemo, useSyncExternalStore } from "react";
import { VILLAGES, zones } from "@/data/geo";
import type { Report, ReportWithEvents } from "@/lib/types";

export type MapEventPayload = Record<string, unknown>;
export type MapListener = (event: MapEventPayload) => void;

function setDimensions(element: HTMLElement, width: number, height: number) {
  Object.defineProperty(element, "clientWidth", { value: width, configurable: true });
  Object.defineProperty(element, "clientHeight", { value: height, configurable: true });
}

export const fakeMaps: FakeMap[] = [];

export function resetFakeMaps(): void {
  fakeMaps.length = 0;
}

export const HIT_LAYER = "village-hit-areas";

export function fireVillageEvent(fakeMap: FakeMap, type: "mousemove" | "click", villageIndex: number) {
  const village = VILLAGES[villageIndex];
  const point = fakeMap.project(village.label);
  fakeMap.fire(
    type,
    {
      point,
      features: [{ properties: { id: village.id } }],
      type,
    },
    HIT_LAYER,
  );
}

export class FakeMap {
  private hit?: { layerId: string; features: FakeMap["renderedFeatures"] };
  readonly options: unknown;
  readonly controls: Array<{ control: unknown; position?: string }> = [];
  readonly touchZoomRotate = { disableRotation() {} };
  readonly keyboard = { disableRotation() {} };
  readonly sources = new Set<string>(["geo-villages"]);
  readonly layers = new Set<string>();
  readonly jumps: unknown[] = [];
  renderedFeatures: Array<{ properties: Record<string, unknown> }> = [];
  removeCalls = 0;

  private zoom = 11;
  private minZoom = 10.5;
  private readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly listeners = new Map<string, Set<MapListener>>();

  constructor(options?: { container?: HTMLElement; minZoom?: number }) {
    this.options = options;
    if (typeof options?.minZoom === "number") this.minZoom = options.minZoom;
    this.canvas = document.createElement("canvas");
    setDimensions(this.canvas, 800, 600);
    this.container = options?.container ?? document.createElement("div");
    setDimensions(this.container, 800, 600);
    fakeMaps.push(this);
  }

  remove(): void {
    this.removeCalls += 1;
  }

  on(type: string, layerOrFn: string | MapListener, maybeFn?: MapListener): this {
    const key = typeof layerOrFn === "string" ? `${type}:${layerOrFn}` : type;
    const fn = typeof layerOrFn === "string" ? maybeFn : layerOrFn;
    if (!fn) return this;
    const group = this.listeners.get(key) ?? new Set<MapListener>();
    group.add(fn);
    this.listeners.set(key, group);
    return this;
  }

  off(type: string, layerOrFn: string | MapListener, maybeFn?: MapListener): this {
    const key = typeof layerOrFn === "string" ? `${type}:${layerOrFn}` : type;
    const fn = typeof layerOrFn === "string" ? maybeFn : layerOrFn;
    if (fn) this.listeners.get(key)?.delete(fn);
    return this;
  }

  fire(type: string, event: MapEventPayload = {}, layerId?: string): this {
    const previousHit = this.hit;
    const payload: MapEventPayload = { type, ...event };
    this.hit = layerId && Array.isArray(event.features)
      ? { layerId, features: event.features }
      : undefined;
    try {
      const general = [...(this.listeners.get(type) ?? [])];
      if (layerId) {
        for (const fn of [...(this.listeners.get(`${type}:${layerId}`) ?? [])]) fn(payload);
        // MapLibre removes delegated features before calling ordinary listeners.
        delete payload.features;
      }
      for (const fn of general) fn(payload);
    } finally {
      this.hit = previousHit;
    }
    return this;
  }

  addControl(control: unknown, position?: string): this {
    this.controls.push({ control, position });
    return this;
  }

  getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  getContainer(): HTMLElement {
    return this.container;
  }

  getZoom(): number {
    return this.zoom;
  }

  getMinZoom(): number {
    return this.minZoom;
  }

  setMinZoom(minZoom: number): this {
    this.minZoom = minZoom;
    return this;
  }

  project(lngLat: [number, number]): { x: number; y: number } {
    const index = VILLAGES.findIndex(
      (village) => village.label[0] === lngLat[0] && village.label[1] === lngLat[1],
    );
    if (index < 0) return { x: 400, y: 300 };
    return {
      x: 120 + (index % 5) * 130,
      y: 180 + Math.floor(index / 5) * 200,
    };
  }

  getSource(id: string): { id: string } | undefined {
    return this.sources.has(id) ? { id } : undefined;
  }

  getLayer(id: string): { id: string } | undefined {
    return this.layers.has(id) ? { id } : undefined;
  }

  addLayer(layer: { id: string }): this {
    this.layers.add(layer.id);
    return this;
  }

  removeLayer(id: string): this {
    this.layers.delete(id);
    return this;
  }

  queryRenderedFeatures(_point?: unknown, options?: { layers?: string[] }) {
    if (this.hit && (!options?.layers || options.layers.includes(this.hit.layerId))) {
      return this.hit.features;
    }
    return this.renderedFeatures;
  }

  jumpTo(options: unknown): this {
    this.jumps.push(options);
    return this;
  }

  asMap(): MapLibreMap {
    return this as unknown as MapLibreMap;
  }
}

export class FakeNavigationControl {
  readonly options: unknown;
  constructor(options?: unknown) {
    this.options = options;
  }
}

export class FakeScaleControl {
  readonly options: unknown;
  constructor(options?: unknown) {
    this.options = options;
  }
}

export class FakeAttributionControl {
  readonly options: unknown;
  constructor(options?: unknown) {
    this.options = options;
  }
}

export const maplibreExports = {
  Map: FakeMap,
  NavigationControl: FakeNavigationControl,
  ScaleControl: FakeScaleControl,
  AttributionControl: FakeAttributionControl,
};

const searchListeners = new Set<() => void>();
let historyWrapped = false;

function ensureHistoryWrapped(): void {
  if (historyWrapped) return;
  historyWrapped = true;
  const originalReplace = window.history.replaceState.bind(window.history);
  window.history.replaceState = (data: unknown, unused: string, url?: string | URL | null) => {
    originalReplace(data, unused, url);
    for (const listener of [...searchListeners]) listener();
  };
  const originalPush = window.history.pushState.bind(window.history);
  window.history.pushState = (data: unknown, unused: string, url?: string | URL | null) => {
    originalPush(data, unused, url);
    for (const listener of [...searchListeners]) listener();
  };
}

function subscribeSearch(listener: () => void): () => void {
  ensureHistoryWrapped();
  searchListeners.add(listener);
  return () => {
    searchListeners.delete(listener);
  };
}

function useFakeSearchParams(): URLSearchParams {
  const search = useSyncExternalStore(subscribeSearch, () => window.location.search);
  return useMemo(() => new URLSearchParams(search), [search]);
}

export const navigation = {
  useSearchParams: useFakeSearchParams,
};

export function setSearch(search: string): void {
  ensureHistoryWrapped();
  const query = search && !search.startsWith("?") ? `?${search}` : search;
  window.history.replaceState(null, "", `http://localhost/${query}`);
}

export interface ScriptedResponse {
  status?: number;
  body?: unknown;
}

export interface RecordedFetch {
  url: string;
  method: string;
}

function normalizeUrl(input: RequestInfo | URL): string {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  return raw.startsWith("http://localhost") ? raw.slice("http://localhost".length) || "/" : raw;
}

const fetchStubOwners = new WeakSet<Pick<TestContext, "after">>();

export function stubFetch(
  t: Pick<TestContext, "after">,
  routes: Record<string, ScriptedResponse[]>,
): { calls: RecordedFetch[] } {
  const queues = new Map<string, ScriptedResponse[]>(
    Object.entries(routes).map(([url, list]) => [url, [...list]]),
  );
  const calls: RecordedFetch[] = [];
  if (!fetchStubOwners.has(t)) {
    const previousGlobalFetch = globalThis.fetch;
    const previousWindowFetch = window.fetch;
    fetchStubOwners.add(t);
    t.after(() => {
      globalThis.fetch = previousGlobalFetch;
      window.fetch = previousWindowFetch;
      fetchStubOwners.delete(t);
    });
  }

  const scripted: typeof fetch = async (input, init) => {
    const url = normalizeUrl(input);
    calls.push({ url, method: init?.method ?? "GET" });
    init?.signal?.throwIfAborted();
    const queue = queues.get(url);
    if (!queue || queue.length === 0) {
      throw new Error(`Unscripted fetch: ${url}`);
    }
    const entry = queue.length > 1 ? queue.shift()! : queue[0];
    const status = entry.status ?? 200;
    return entry.body === undefined
      ? new Response(null, { status })
      : Response.json(entry.body, { status });
  };

  globalThis.fetch = scripted;
  window.fetch = scripted;

  return { calls };
}

export async function flush(): Promise<void> {
  await act(async () => {
    await yieldTurn();
  });
}

export function makeReport(overrides: Partial<Report> = {}): Report {
  const villageId = overrides.village === undefined ? VILLAGES[0].id : overrides.village;
  const matchedZone =
    zones.features.find((feature) => feature.properties.village === (villageId ?? VILLAGES[0].id)) ??
    zones.features[0];
  const timestamp = new Date(Date.now() - 30 * 60_000).toISOString();

  return {
    id: "00000000-0000-4000-8000-000000000001",
    type: "sighting",
    species: "tiger",
    crop: null,
    areaAcres: null,
    hazard: null,
    affectedZones: [],
    village: villageId,
    zone: matchedZone.properties.id,
    lng: matchedZone.properties.label[0],
    lat: matchedZone.properties.label[1],
    severity: "high",
    status: "new",
    source: "ranger",
    summary: "Synthetic tracks recorded near marker alpha.",
    reportedAt: timestamp,
    updatedAt: timestamp,
    createdBy: null,
    ...overrides,
  };
}

export function makeReportDetail(overrides: Partial<ReportWithEvents> = {}): ReportWithEvents {
  const base = makeReport(overrides);
  return {
    ...base,
    events: overrides.events ?? [
      {
        id: `event-${base.id}`,
        reportId: base.id,
        status: base.status,
        at: base.reportedAt,
        by: null,
        note: "Synthetic status entry.",
      },
    ],
  };
}
