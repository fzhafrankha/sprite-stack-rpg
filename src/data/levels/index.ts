import type { LevelDef, LevelId } from "../../types/level";
import { forest01 } from "./forest01";

const FOREST_IDS = Array.from({ length: 15 }, (_, i) => `forest-${String(i + 1).padStart(2, "0")}` as LevelId);

/** Every level in play order: forest-01 .. forest-15, then the castle. */
// shortcut: levels 2..16 are copies of forest-01 until the maps stream draws them.
export const LEVELS: readonly LevelDef[] = [
  forest01,
  ...FOREST_IDS.slice(1).map((id, i) => ({ ...forest01, id, name: `Forest ${i + 2}` })),
  { ...forest01, id: "castle", name: "Castle", biome: "castle" },
];
