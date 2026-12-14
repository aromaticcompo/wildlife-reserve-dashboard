// Usage: npm run db:seed  (reads DATABASE_URL from .env.local)
// Replaces all reports with about 60 realistic ones over the past 14 days.
// Deterministic: the same seed gives the same reports, relative to now.
import postgres from "postgres";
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

const COUNT = 60;
const DAYS = 14;

// Small seeded PRNG (mulberry32) so runs are repeatable.
let state = 20261212;
function rand(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
function weighted<T>(pairs: [T, number][]): T {
  let r = rand() * pairs.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of pairs) if ((r -= w) < 0) return v;
  return pairs[pairs.length - 1][0];
}
const jitter = (d: number) => (rand() - 0.5) * 2 * d;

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
function villagePlace(kinds: readonly string[]): Place {
  const v = pick(SEED_VILLAGES);
  const kind = pick(kinds);
  return { village: v.id, zone: `${v.id}-${kind}`, lng: v.centre[0] + jitter(0.006), lat: v.centre[1] + jitter(0.005) };
}
function reservePlace(): Place {
  const z = pick(RESERVE_ZONES);
  return { village: null, zone: z.id, lng: z.centre[0] + jitter(0.02), lat: z.centre[1] + jitter(0.01) };
}

interface Row {
  type: ReportType; species: Species | null; crop: string | null; area_acres: number | null;
  hazard: Hazard | null; affected_zones: string[]; village: string | null; zone: string;
  lng: number; lat: number; severity: Severity; status: Status; source: Source;
  summary: string; reported_at: Date;
}

function makeReport(now: number): Row {
  const type = weighted<ReportType>([["sighting", 24], ["crop_damage", 16], ["conflict", 14], ["disaster", 4]]);
  const reportedAt = new Date(now - Math.pow(rand(), 1.3) * DAYS * 86_400_000);
  const base = { crop: null, area_acres: null, hazard: null, affected_zones: [] as string[] };

  if (type === "sighting") {
    const species = weighted(SIGHTING_SPECIES);
    const inReserve = rand() < 0.45;
    const place = inReserve ? reservePlace() : villagePlace(["forest-edge", "farmland", "water"]);
    const big = ["tiger", "leopard", "asian_elephant", "sloth_bear"].includes(species);
    const severity: Severity = inReserve ? "low" : big ? (place.zone.endsWith("residential") ? "critical" : "high") : "low";
    const source = weighted<Source>([["camera_trap", inReserve ? 5 : 1], ["ranger", 3], ["villager_call", inReserve ? 0 : 4]]);
    const where = inReserve ? "on the reserve track" : place.zone.endsWith("water") ? "at the tank bund" : "near the forest edge";
    return { ...base, type, species, ...place, severity, source, summary: `${NAMES[species]} seen ${where}.`, status: "new", reported_at: reportedAt };
  }
  if (type === "conflict") {
    const species = weighted(CONFLICT_SPECIES);
    const place = villagePlace(["residential", "farmland", "school-market", "forest-edge"]);
    const severity = weighted<Severity>([["medium", 3], ["high", 4], ["critical", place.zone.endsWith("residential") || place.zone.endsWith("school-market") ? 3 : 1]]);
    const what = pick(["entered a cattle shed", "damaged a compound wall", "blocked the village road", "attacked livestock", "was seen behind houses at night"]);
    return { ...base, type, species, ...place, severity, source: "villager_call", summary: `${NAMES[species]} ${what}.`, status: "new", reported_at: reportedAt };
  }
  if (type === "crop_damage") {
    const [species, crops] = weighted(CROP_RAIDERS.map(([s, c, w]) => [[s, c] as const, w]));
    const crop = pick(crops);
    const place = villagePlace(["farmland", "forest-edge"]);
    const acres = Math.round((0.2 + rand() * (species === "asian_elephant" ? 4 : 1.5)) * 4) / 4;
    const severity: Severity = acres >= 3 ? "high" : acres >= 1 ? "medium" : "low";
    return {
      ...base, type, species, crop, area_acres: acres, ...place, severity,
      source: weighted<Source>([["villager_call", 4], ["ranger", 1]]),
      summary: `${NAMES[species]} damaged ${acres} acres of ${crop}.`, status: "new", reported_at: reportedAt,
    };
  }
  const hazard = weighted<Hazard>([[HAZARDS[0], 3], [HAZARDS[1], 3], [HAZARDS[2], 2], [HAZARDS[3], 1]]);
  const v = pick(SEED_VILLAGES);
  const kinds = hazard === "earthquake" ? VILLAGE_ZONE_KINDS : hazard === "erosion_landslide" ? ["forest-edge", "water"] : ["water", "farmland"];
  const affected = kinds.map((k) => `${v.id}-${k}`);
  const severity = weighted<Severity>([["medium", 2], ["high", 3], ["critical", 1]]);
  return {
    ...base, type, species: null, hazard, affected_zones: affected,
    village: v.id, zone: affected[0], lng: v.centre[0] + jitter(0.004), lat: v.centre[1] + jitter(0.004),
    severity, source: "alert_system",
    summary: `${HAZARD_NAMES[hazard]} alert for ${v.name}: ${affected.length} zones affected.`,
    status: "new", reported_at: reportedAt,
  };
}

/** Older reports are further along; urgent ones move faster. */
function finalStatus(ageHours: number, severity: Severity): Status {
  const hoursPerStep = { critical: 8, high: 30, medium: 72, low: 110 }[severity];
  const progress = Math.min(3, Math.floor(ageHours / (hoursPerStep * (0.6 + rand() * 1.2))));
  return STATUSES[progress];
}

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const sql = postgres(url, { max: 1 });

const now = Date.now();
const rows = Array.from({ length: COUNT }, () => makeReport(now)).sort((a, b) => +a.reported_at - +b.reported_at);

await sql.begin(async (tx) => {
  await tx`delete from reports`;
  for (const r of rows) {
    const ageHours = (now - +r.reported_at) / 3_600_000;
    const status = finalStatus(ageHours, r.severity);
    // Space status changes evenly between report time and now (at most 2 days per step).
    const steps = STATUSES.indexOf(status);
    const stepMs = Math.min((now - +r.reported_at) / (steps + 1), 2 * 86_400_000);
    const times = Array.from({ length: steps + 1 }, (_, i) => new Date(+r.reported_at + i * stepMs));
    const [{ id }] = await tx`
      insert into reports ${tx({ ...r, status, updated_at: times[steps] })}
      returning id`;
    for (let i = 0; i <= steps; i++) {
      await tx`insert into report_events (report_id, status, at, by_name)
               values (${id}, ${STATUSES[i]}, ${times[i]}, ${i === 0 ? null : "Seed data"})`;
    }
  }
});
await sql.end();
console.log(`Seeded ${rows.length} reports.`);
