// Shared types for the whole app. Extend only by adding new keys, so parallel
// PRs never edit the same lines.

export const REPORT_TYPES = ["sighting", "conflict", "crop_damage", "disaster"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** In workflow order: New → Acknowledged → Responding → Resolved. */
export const STATUSES = ["new", "acknowledged", "responding", "resolved"] as const;
export type Status = (typeof STATUSES)[number];

export const SOURCES = ["ranger", "villager_call", "camera_trap", "alert_system"] as const;
export type Source = (typeof SOURCES)[number];

export const SPECIES = [
  "tiger",
  "leopard",
  "asian_elephant",
  "gaur",
  "sloth_bear",
  "dhole",
  "sambar",
  "chital",
  "wild_boar",
  "mugger_crocodile",
  "king_cobra",
  "indian_peafowl",
] as const;
export type Species = (typeof SPECIES)[number];

export const HAZARDS = ["flash_flood", "flood", "erosion_landslide", "earthquake"] as const;
export type Hazard = (typeof HAZARDS)[number];

/** A signed-in staff member, as recorded on each change. */
export interface StaffRef {
  id: string;
  name: string;
}

export interface Report {
  id: string;
  type: ReportType;
  /** Animal for sightings, conflict and crop damage. */
  species: Species | null;
  /** Crop name, for crop damage. */
  crop: string | null;
  /** Area damaged in acres, for crop damage. */
  areaAcres: number | null;
  /** Hazard, for disaster alerts. */
  hazard: Hazard | null;
  /** Zone ids a disaster alert affects. Empty for other types. */
  affectedZones: string[];
  /** Village id, or null for a place inside the reserve. */
  village: string | null;
  /** Zone id (village zone or reserve zone). */
  zone: string;
  lng: number;
  lat: number;
  severity: Severity;
  status: Status;
  source: Source;
  summary: string;
  reportedAt: string;
  updatedAt: string;
  /** Null for reports added by the seed or the simulator. */
  createdBy: StaffRef | null;
}

export interface StatusEvent {
  id: string;
  reportId: string;
  status: Status;
  at: string;
  by: StaffRef | null;
  note: string | null;
}

export interface ReportWithEvents extends Report {
  events: StatusEvent[];
}

export interface ReportFilters {
  type?: ReportType[];
  severity?: Severity[];
  status?: Status[];
  village?: string[];
  /** ISO time; only reports at or after it. */
  since?: string;
  /** ISO time; only reports before it. */
  until?: string;
}

export const CROPS = ["paddy", "banana", "sugarcane", "maize", "ragi", "groundnut", "sweet potato", "tomato", "beans"] as const;
