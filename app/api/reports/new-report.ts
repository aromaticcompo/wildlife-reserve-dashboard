import { affectedChoices, placeAt } from "@/components/report-form/place";
import { CROPS, HAZARDS, REPORT_TYPES, SEVERITIES, SOURCES, SPECIES } from "@/lib/types";
import { BadRequest } from "./filters";

function choice<T extends string>(values: readonly T[], value: unknown, field: string) {
  const match = values.find(v => v === value);
  if (!match) throw new BadRequest("Choose a valid " + field + ".");
  return match;
}

export function parseNewReport(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BadRequest("Expected a report.");
  const data = body as Record<string, unknown>;
  const type = choice(REPORT_TYPES, data.type, "type");
  const severity = choice(SEVERITIES, data.severity, "severity");
  const source = choice(SOURCES, data.source, "source");
  const { lng, lat, summary = "" } = data;
  if (typeof lng !== "number" || typeof lat !== "number" || !Number.isFinite(lng) || !Number.isFinite(lat))
    throw new BadRequest("Set the place.");
  const location = placeAt([lng, lat]);
  if (!location) throw new BadRequest("That point is outside the villages and the reserve. Pick another.");
  if (typeof summary !== "string" || summary.trim().length > 500 || summary.includes("\0"))
    throw new BadRequest("Enter a summary of up to 500 characters.");

  const disaster = type === "disaster";
  const damage = type === "crop_damage";
  if ((disaster && data.species != null) || (!disaster && (data.hazard != null || data.affectedZones != null))
    || (!damage && (data.crop != null || data.areaAcres != null))) {
    throw new BadRequest("Remove fields that do not apply to this type.");
  }
  const species = disaster ? null : choice(SPECIES, data.species, "animal species");
  const hazard = disaster ? choice(HAZARDS, data.hazard, "hazard") : null;
  const crop = damage ? choice(CROPS, data.crop, "crop") : null;
  let areaAcres = null;
  if (damage) {
    const area = data.areaAcres;
    if (typeof area !== "number" || !Number.isFinite(area) || area <= 0 || area > 9999)
      throw new BadRequest("Enter an area above zero and up to 9999 acres.");
    areaAcres = Math.round((area + Number.EPSILON) * 100) / 100;
    if (!areaAcres) throw new BadRequest("Area must round to at least 0.01 acres.");
  }
  let affectedZones: string[] = [];
  if (disaster) {
    const ids = data.affectedZones;
    const allowed = new Set(affectedChoices(location.zone).map(c => c.zone));
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length || !ids.every(id => allowed.has(id)))
      throw new BadRequest("Choose one or more distinct zones from this area.");
    affectedZones = ids;
  }
  return { type, severity, source, lng, lat, ...location, summary: summary.trim(), species, hazard, crop, areaAcres, affectedZones };
}
