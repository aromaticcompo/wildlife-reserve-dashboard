import type { CROPS } from "@/lib/types";

export type Crop = (typeof CROPS)[number];

export const CROP_INFO: Record<Crop, { name: string }> = {
  paddy: { name: "Paddy" },
  banana: { name: "Banana" },
  sugarcane: { name: "Sugarcane" },
  maize: { name: "Maize" },
  ragi: { name: "Ragi" },
  groundnut: { name: "Groundnut" },
  "sweet potato": { name: "Sweet potato" },
  tomato: { name: "Tomato" },
  beans: { name: "Beans" },
};
