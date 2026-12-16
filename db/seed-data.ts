import { inside, polygons, zoneById } from "../data/geo";
// Seed report generator, kept apart from the database so it can be tested.
import {
  HAZARDS,
  STATUSES,
  type Hazard,
  type ReportType,
  type Severity,
  type Source,
  type Species,
  type Status,
} from "../lib/types";
import { RESERVE_ZONES, SEED_VILLAGES, VILLAGE_ZONE_KINDS } from "./seed-places";

export const SEED_COUNT = 60;
export const SEED_DAYS = 14;
type Random = () => number;

// Small seeded PRNG (mulberry32) so runs are repeatable.
export function mulberry32(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(rand: Random, xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
export function weighted<T>(rand: Random, pairs: [T, number][]): T {
  let r = rand() * pairs.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of pairs) if ((r -= w) < 0) return v;
  return pairs[pairs.length - 1][0];
}

function placeIn(rand: Random, zone: string): Place {
  const feature = zoneById(zone);
  if (!feature) throw new Error(`Unknown zone ${zone}`);
  const vertices = polygons(feature.geometry).flat(2);
  const xs = vertices.map(p => p[0]), ys = vertices.map(p => p[1]);
  const west = Math.min(...xs), south = Math.min(...ys);
  const width = Math.max(...xs) - west, height = Math.max(...ys) - south;
  for (let attempt = 0; attempt < 10000; attempt++) {
    const lng = west + rand() * width, lat = south + rand() * height;
    if (inside(feature.geometry, [lng, lat])) {
      return { zone, village: feature.properties.village, lng, lat };
    }
  }
  throw new Error(`Could not sample ${zone}`);
}

// Which animals turn up where, and how often.
const SIGHTING_SPECIES: [Species, number][] = [
  ["chital", 10], ["sambar", 7], ["indian_peafowl", 8], ["wild_boar", 7],
  ["asian_elephant", 6], ["gaur", 5], ["leopard", 4], ["tiger", 3],
  ["sloth_bear", 3], ["dhole", 3], ["mugger_crocodile", 2], ["king_cobra", 2],
];
const CONFLICT_SPECIES: [Species, number][] = [
  ["asian_elephant", 8], ["leopard", 5], ["wild_boar", 4], ["tiger", 2],
  ["sloth_bear", 2], ["king_cobra", 2], ["mugger_crocodile", 1],
];
const CROP_RAIDERS: [Species, string[], number][] = [
  ["asian_elephant", ["paddy", "banana", "sugarcane", "maize"], 8],
  ["wild_boar", ["maize", "ragi", "groundnut", "sweet potato"], 7],
  ["gaur", ["ragi", "paddy"], 2],
  ["indian_peafowl", ["groundnut", "tomato"], 2],
  ["sambar", ["ragi", "beans"], 1],
];

const NAMES: Record<Species, string> = {
  tiger: "Tiger", leopard: "Leopard", asian_elephant: "Elephant", gaur: "Gaur",
  sloth_bear: "Sloth bear", dhole: "Dhole pack", sambar: "Sambar", chital: "Chital herd",
  wild_boar: "Wild boar", mugger_crocodile: "Mugger crocodile", king_cobra: "King cobra",
  indian_peafowl: "Peafowl",
};
const HAZARD_NAMES: Record<Hazard, string> = {
  flash_flood: "Flash flood", flood: "Flooding", erosion_landslide: "Bank erosion and landslip",
  earthquake: "Tremor",
};

interface Place { village: string | null; zone: string; lng: number; lat: number }
function villagePlace(rand: Random, kinds: readonly string[]): Place {
  const v = pick(rand, SEED_VILLAGES);
  const kind = pick(rand, kinds);
  return placeIn(rand, `${v.id}-${kind}`);
}
function reservePlace(rand: Random): Place {
  return placeIn(rand, pick(rand, RESERVE_ZONES).id);
}

export interface SeedRow {
  type: ReportType; species: Species | null; crop: string | null; area_acres: number | null;
  hazard: Hazard | null; affected_zones: string[]; village: string | null; zone: string;
  lng: number; lat: number; severity: Severity; status: Status; source: Source;
  summary: string; reported_at: Date;
}

export function makeReport(
  now: number,
  rand: Random,
  opts: { typeWeights?: [ReportType, number][]; maxAgeDays?: number } = {},
): SeedRow {
  const type = weighted<ReportType>(rand, opts.typeWeights ?? [["sighting", 24], ["crop_damage", 16], ["conflict", 14], ["disaster", 4]]);
  const reportedAt = new Date(now - Math.pow(rand(), 1.3) * (opts.maxAgeDays ?? SEED_DAYS) * 86_400_000);
  const base = { crop: null, area_acres: null, hazard: null, affected_zones: [] as string[] };

  if (type === "sighting") {
    const species = weighted(rand, SIGHTING_SPECIES);
    const inReserve = rand() < 0.45;
    const place = inReserve ? reservePlace(rand) : villagePlace(rand, ["forest-edge", "farmland", "water", "residential"]);
    const residential = place.zone.endsWith("-residential");
    const big = ["tiger", "leopard", "asian_elephant", "sloth_bear"].includes(species);
    const severity: Severity = inReserve ? "low" : big ? (residential ? "critical" : "high") : "low";
    const source = weighted<Source>(rand, [["camera_trap", inReserve ? 5 : 1], ["ranger", 3], ["villager_call", inReserve ? 0 : 4]]);
    const where = inReserve ? "on the reserve track" : place.zone.endsWith("water") ? "at the tank bund" : residential ? "near houses" : "near the forest edge";
    return { ...base, type, species, ...place, severity, source, summary: `${NAMES[species]} seen ${where}.`, status: "new", reported_at: reportedAt };
  }
  if (type === "conflict") {
    const species = weighted(rand, CONFLICT_SPECIES);
    const place = villagePlace(rand, ["residential", "farmland", "school-market", "forest-edge"]);
    const severity = weighted<Severity>(rand, [["medium", 3], ["high", 4], ["critical", place.zone.endsWith("residential") || place.zone.endsWith("school-market") ? 3 : 1]]);
    const what = pick(rand, ["entered a cattle shed", "damaged a compound wall", "blocked the village road", "attacked livestock", "was seen behind houses at night"]);
    return { ...base, type, species, ...place, severity, source: "villager_call", summary: `${NAMES[species]} ${what}.`, status: "new", reported_at: reportedAt };
  }
  if (type === "crop_damage") {
    const [species, crops] = weighted(rand, CROP_RAIDERS.map(([s, c, w]) => [[s, c] as const, w]));
    const crop = pick(rand, crops);
    const place = villagePlace(rand, ["farmland", "forest-edge"]);
    const acres = Math.round((0.2 + rand() * (species === "asian_elephant" ? 4 : 1.5)) * 4) / 4;
    const severity: Severity = acres >= 3 ? "high" : acres >= 1 ? "medium" : "low";
    return {
      ...base, type, species, crop, area_acres: acres, ...place, severity,
      source: weighted<Source>(rand, [["villager_call", 4], ["ranger", 1]]),
      summary: `${NAMES[species]} damaged ${acres} acres of ${crop}.`, status: "new", reported_at: reportedAt,
    };
  }
  const hazard = weighted<Hazard>(rand, [[HAZARDS[0], 3], [HAZARDS[1], 3], [HAZARDS[2], 2], [HAZARDS[3], 1]]);
  const v = pick(rand, SEED_VILLAGES);
  const kinds = hazard === "earthquake" ? VILLAGE_ZONE_KINDS : hazard === "erosion_landslide" ? ["forest-edge", "water"] : ["water", "farmland"];
  const affected = kinds.map((k) => `${v.id}-${k}`);
  const severity = weighted<Severity>(rand, [["medium", 2], ["high", 3], ["critical", 1]]);
  return {
    ...base, type, species: null, hazard, affected_zones: affected,
    ...placeIn(rand, affected[0]),
    severity, source: "alert_system",
    summary: `${HAZARD_NAMES[hazard]} alert for ${v.name}: ${affected.length} zones affected.`,
    status: "new", reported_at: reportedAt,
  };
}

/** Older reports are further along; urgent ones move faster. */
function finalStatus(rand: Random, ageHours: number, severity: Severity): Status {
  const hoursPerStep = { critical: 8, high: 30, medium: 72, low: 110 }[severity];
  const progress = Math.min(3, Math.floor(ageHours / (hoursPerStep * (0.6 + rand() * 1.2))));
  return STATUSES[progress];
}

export interface SeedReport {
  row: SeedRow & { updated_at: Date };
  /** Status history, oldest first; the last entry matches row.status. */
  events: { status: Status; at: Date }[];
}

/**
 * Builds the seed reports, oldest first. Same `seed` and `now` give the same
 * reports. Pure: touches no database.
 */
export function generateSeedReports(now: number, seed = 20261212, count = SEED_COUNT): SeedReport[] {
  const rand = mulberry32(seed);
  const rows = Array.from({ length: count }, () => makeReport(now, rand)).sort((a, b) => +a.reported_at - +b.reported_at);
  return rows.map((r) => {
    const ageHours = (now - +r.reported_at) / 3_600_000;
    const status = finalStatus(rand, ageHours, r.severity);
    // Space status changes evenly between report time and now (at most 2 days per step).
    const steps = STATUSES.indexOf(status);
    const stepMs = Math.min((now - +r.reported_at) / (steps + 1), 2 * 86_400_000);
    const events = STATUSES.slice(0, steps + 1).map((st, i) => ({ status: st, at: new Date(+r.reported_at + i * stepMs) }));
    return { row: { ...r, status, updated_at: events[steps].at }, events };
  });
}
