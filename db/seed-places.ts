import { reserve, VILLAGES } from "../data/geo";

export interface SeedVillage {
  id: string;
  name: string;
  /** Rough centre, [lng, lat], on the Kabini forest edge. */
  centre: [number, number];
}

export const SEED_VILLAGES: SeedVillage[] = VILLAGES.map(
  ({ id, name, label }) => ({ id, name, centre: label }),
);

/** Zone kinds every village has; zone id is `${village}-${kind}`. */
export const VILLAGE_ZONE_KINDS = [
  "residential",
  "farmland",
  "school-market",
  "forest-edge",
  "water",
] as const;

/** Reserve zones; the reserve lies south of the villages. */
export const RESERVE_ZONES: { id: string; centre: [number, number] }[] = reserve.features
  .filter(f => f.properties.kind !== "reserve")
  .map(({ properties }) => ({ id: properties.id, centre: properties.label }));
