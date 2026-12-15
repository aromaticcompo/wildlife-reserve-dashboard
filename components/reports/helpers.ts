import { VILLAGES, zoneById } from "@/data/geo";
import { REPORT_TYPES, SEVERITIES, STATUSES, type Report, type Species, type Hazard, type Source } from "@/lib/types";

export const labels: Record<Report["type" | "severity" | "status"] | Species | Hazard | Source, string> = {
  sighting: "Wildlife sighting", conflict: "Human–wildlife conflict",
  crop_damage: "Crop damage", disaster: "Disaster alert",
  low: "Low", medium: "Medium", high: "High", critical: "Critical",
  new: "New", acknowledged: "Acknowledged", responding: "Responding", resolved: "Resolved",
  ranger: "Ranger", villager_call: "Villager call", camera_trap: "Camera trap", alert_system: "Alert system",
  tiger: "Tiger", leopard: "Leopard", asian_elephant: "Asian elephant", gaur: "Gaur",
  sloth_bear: "Sloth bear", dhole: "Dhole", sambar: "Sambar", chital: "Chital",
  wild_boar: "Wild boar", mugger_crocodile: "Mugger crocodile", king_cobra: "King cobra",
  indian_peafowl: "Indian peafowl", flash_flood: "Flash flood", flood: "Flood",
  erosion_landslide: "Erosion / landslide", earthquake: "Earthquake",
};

export function cropLabel(crop: string) {
  return crop.charAt(0).toUpperCase() + crop.slice(1);
}

export function coordinates(lat: number, lng: number) {
  return `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lng).toFixed(5)}° ${lng < 0 ? "W" : "E"}`;
}

// "Asian elephant" and "Indian peafowl" keep their capital; other animals read lower case.
function lowerAnimal(name: string) {
  return /^(Asian|Indian)\b/.test(name) ? name : name.toLowerCase();
}

export function subject(r: Report) {
  if (r.hazard) return labels[r.hazard];
  const animal = r.species && labels[r.species];
  if (!r.crop) return animal || labels[r.type];
  const crop = cropLabel(r.crop);
  return animal ? `${crop}, damaged by ${lowerAnimal(animal)}` : crop;
}

const villages = new Map(VILLAGES.map(v => [v.id, v.name]));
villages.set("reserve", "Tiger reserve");

function zoneLabel(id: string) {
  const zone = zoneById(id)?.properties;
  if (!zone) return "Unknown zone";
  switch (zone.kind) {
    case "school-market": return "School / market";
    case "forest-edge": return "Forest edge";
    case "residential": return "Residential";
    case "farmland": return "Farmland";
    case "water": return "Water";
    default: return zone.name;
  }
}

export function place(id: string) {
  const village = zoneById(id)?.properties.village;
  return `${villages.get(village ?? "reserve")}, ${zoneLabel(id).toLowerCase()}`;
}

export const facets = ["type", "severity", "status", "village"] as const;
type Facet = typeof facets[number];
export const options = {
  type: REPORT_TYPES, severity: SEVERITIES, status: STATUSES, village: [...villages.keys()],
};
export function optionLabel(value: string) {
  return villages.get(value) ?? labels[value as keyof typeof labels];
}

export const ranges = { "24": "24 hours", "168": "7 days", "720": "30 days", all: "All time" };
export const groups = { none: "None", village: "Village", zone: "Zone", type: "Type" };
export type Filters = Record<Facet, string[]> & { hours: keyof typeof ranges };

export function readFilters(query: URLSearchParams): Filters {
  function selected(key: Facet) {
    const values = query.getAll(key).flatMap(value => value.split(","));
    return options[key].filter(value => values.includes(value));
  }
  const hours = query.get("hours");
  return {
    type: selected("type"), severity: selected("severity"),
    status: selected("status"), village: selected("village"),
    hours: hours && Object.hasOwn(ranges, hours) ? hours as Filters["hours"] : "168",
  };
}

export function writeFilters(query: URLSearchParams, filters: Filters) {
  const next = new URLSearchParams(query);
  for (const key of facets) {
    next.delete(key);
    if (filters[key].length) next.set(key, filters[key].join(","));
  }
  next.delete("hours");
  if (filters.hours !== "168") next.set("hours", filters.hours);
  return next;
}

// The API already applied the selected time range.
export function filterReports(rows: Report[], filters: Filters, except?: Facet) {
  return rows.filter(row => facets.every(key =>
    key === except || !filters[key].length || filters[key].includes(row[key] ?? "reserve")
  ));
}

export function counts(rows: Report[], filters: Filters, key: Facet) {
  const result = new Map<string, number>();
  for (const row of filterReports(rows, filters, key)) {
    const value = row[key] ?? "reserve";
    result.set(value, (result.get(value) ?? 0) + 1);
  }
  return result;
}

export function reportSummary(count: number, hours: Filters["hours"]) {
  const period = hours === "all" ? "across all time" : `in the last ${ranges[hours]}`;
  return `${count} ${count === 1 ? "report" : "reports"} ${period}`;
}

export function groupReports(rows: Report[], by: keyof typeof groups) {
  const result = new Map<string, Report[]>();
  for (const r of rows) {
    const name = by === "none" ? "" : by === "type" ? labels[r.type]
      : !r.village ? "Tiger reserve" : by === "zone" ? place(r.zone) : optionLabel(r.village);
    if (!result.has(name)) result.set(name, []);
    result.get(name)!.push(r);
  }
  return result;
}

export function relativeTime(iso: string, now: number) {
  const minutes = Math.floor((now - Date.parse(iso)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + " min ago";
  if (minutes < 1440) return Math.floor(minutes / 60) + " h ago";
  const days = Math.floor(minutes / 1440);
  return days + (days === 1 ? " day ago" : " days ago");
}
