import { filterReports, type Filters } from "@/components/reports/helpers";
import { CROPS, SPECIES, type Report } from "@/lib/types";

type Totals = Map<string, { hundredths: number; count: number }>;

function add(totals: Totals, id: string | null, hundredths: number) {
  if (!id) return;
  const entry = totals.get(id) ?? { hundredths: 0, count: 0 };
  entry.hundredths += hundredths;
  entry.count++;
  totals.set(id, entry);
}

function topTwo<T extends string>(ids: readonly T[], totals: Totals) {
  // Stable sorting keeps the original id order for exact ties.
  return ids.filter(id => totals.has(id)).sort((a, b) => {
    const left = totals.get(a)!;
    const right = totals.get(b)!;
    return right.hundredths - left.hundredths || right.count - left.count;
  }).slice(0, 2);
}

export function cropSummary(rows: Report[], villageId: string, hours: Filters["hours"], now: number) {
  const matches = filterReports(rows, { hours, village: [villageId], type: ["crop_damage"] }, now);
  const crops: Totals = new Map();
  const animals: Totals = new Map();
  let total = 0;
  for (const row of matches) {
    // Reports store hundredths of an acre. Keep ties exact when adding decimals.
    const hundredths = Math.round((row.areaAcres ?? 0) * 100);
    total += hundredths;
    add(crops, row.crop, hundredths);
    add(animals, row.species, hundredths);
  }
  return {
    reports: matches.length, acres: total / 100,
    crops: topTwo(CROPS, crops), animals: topTwo(SPECIES, animals),
  };
}

export function formatAcres(n: number) {
  return String(Math.round(n * 100) / 100);
}

export function acreUnit(acres: number) {
  return acres === 1 ? "acre" : "acres";
}
