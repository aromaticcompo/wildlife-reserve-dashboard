// Provisional places for seed data only. PR 4 (geography) draws the real
// village, zone and reserve shapes and may rename or move these; when it does,
// update this file to match and re-run the seed. Names are placeholders and
// have not yet been checked against real villages nearby.

export interface SeedVillage {
  id: string;
  name: string;
  /** Rough centre, [lng, lat], on the Kabini forest edge. */
  centre: [number, number];
}

export const SEED_VILLAGES: SeedVillage[] = [
  { id: "malegudda", name: "Malegudda", centre: [76.236, 11.972] },
  { id: "hosakoppa", name: "Hosakoppa", centre: [76.258, 11.985] },
  { id: "kerehalli", name: "Kerehalli", centre: [76.281, 11.979] },
  { id: "siddanur", name: "Siddanur", centre: [76.302, 11.991] },
  { id: "bilikere", name: "Bilikere", centre: [76.224, 11.951] },
  { id: "chikkamatti", name: "Chikkamatti", centre: [76.318, 11.968] },
  { id: "tavarekatte", name: "Tavarekatte", centre: [76.269, 12.004] },
  { id: "nagavalli", name: "Nagavalli", centre: [76.245, 12.012] },
  { id: "honnapura", name: "Honnapura", centre: [76.296, 12.016] },
  { id: "kalkunda", name: "Kalkunda", centre: [76.333, 11.994] },
];

/** Zone kinds every village has; zone id is `${village}-${kind}`. */
export const VILLAGE_ZONE_KINDS = [
  "residential",
  "farmland",
  "school-market",
  "forest-edge",
  "water",
] as const;

/** Reserve zones; the reserve lies south of the villages. */
export const RESERVE_ZONES: { id: string; centre: [number, number] }[] = [
  { id: "reserve-core", centre: [76.27, 11.905] },
  { id: "reserve-buffer", centre: [76.27, 11.932] },
  { id: "reserve-corridor", centre: [76.215, 11.93] },
];
