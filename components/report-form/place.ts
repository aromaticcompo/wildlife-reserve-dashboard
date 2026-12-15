import { inside, reserve, VILLAGES, zoneById, zones } from "@/data/geo";
import type { LngLat } from "../map/region";
import { place } from "../reports/helpers";

const reserveZones = reserve.features.filter(f => ["core", "buffer", "corridor"].includes(f.properties.kind));

export function placeAt(point: LngLat) {
  const feature = zones.features.find(f => inside(f.geometry, point))
    ?? reserveZones.find(f => inside(f.geometry, point));
  if (!feature) return null;
  const { village, id } = feature.properties;
  return { village, zone: id };
}

export function zoneChoices() {
  const grouped = VILLAGES.flatMap(v => zones.features.filter(f => f.properties.village === v.id));
  return [...grouped, ...reserveZones].map(({ properties: { id, label } }) =>
    ({ zone: id, label: place(id), point: label }));
}

export function affectedChoices(zone: string) {
  const village = zoneById(zone)?.properties.village;
  return zoneChoices().filter(choice => zoneById(choice.zone)?.properties.village === village);
}

export function isPlacing(staff: boolean, search = window.location.search) {
  return staff && new URLSearchParams(search).get("log") === "1";
}

export function logHref(search: string) {
  const query = new URLSearchParams(search);
  query.set("log", "1");
  query.delete("report");
  return query;
}

export function pointHref(search: string, point: LngLat) {
  const query = new URLSearchParams(search);
  query.set("at", point.map(n => n.toFixed(6)).join(","));
  return query;
}

export function doneHref(search: string, newId?: string) {
  const query = new URLSearchParams(search);
  query.delete("log");
  query.delete("at");
  if (newId) query.set("report", newId);
  return query;
}

export function readPoint(search: string | URLSearchParams): LngLat | null {
  const at = new URLSearchParams(search).get("at");
  if (!at || at.length > 64) return null;
  const parts = at.split(",");
  if (parts.length !== 2 || parts.some(s => !/^-?\d+(\.\d+)?$/.test(s))) return null;
  const [lng, lat] = parts.map(Number);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return null;
  return [lng, lat];
}
