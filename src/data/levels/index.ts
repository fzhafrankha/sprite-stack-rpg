import type { BiomeDef, LevelDef } from "../../types/level";
import { forest01 } from "./forest01";
import { forest02 } from "./forest02";
import { forest03 } from "./forest03";
import { forest04 } from "./forest04";
import { forest05 } from "./forest05";
import { forest06 } from "./forest06";
import { forest07 } from "./forest07";
import { forest08 } from "./forest08";
import { forest09 } from "./forest09";
import { forest10 } from "./forest10";
import { forest11 } from "./forest11";
import { forest12 } from "./forest12";
import { forest13 } from "./forest13";
import { forest14 } from "./forest14";
import { forest15 } from "./forest15";
import { castle } from "./castle";

/** The journey in play order. A new biome is a new entry here (before the castle), its level files and its art. */
export const BIOMES: readonly BiomeDef[] = [
  {
    id: "cursedForest",
    name: "Cursed Forest",
    levels: [
      forest01, forest02, forest03, forest04, forest05,
      forest06, forest07, forest08, forest09, forest10,
      forest11, forest12, forest13, forest14, forest15,
    ],
    track: "forest",
    intro: null,
    objective: "Reach the shrine",
  },
  { id: "castle", name: "Castle", levels: [castle], track: "castle", intro: "toCastle", objective: "Reach the cage" },
];

/** Every level in play order; a level's index here is its number everywhere else (save, flow, map). */
export const LEVELS: readonly LevelDef[] = BIOMES.flatMap((b) => b.levels);

/** The biome a level (index into LEVELS) belongs to. */
export function biomeAt(level: number): BiomeDef {
  let first = 0;
  for (const biome of BIOMES) {
    if (level < first + biome.levels.length) return biome;
    first += biome.levels.length;
  }
  return BIOMES[BIOMES.length - 1]!;
}

/** Index in LEVELS of a biome's first level. */
export function firstLevelOf(biome: BiomeDef): number {
  return LEVELS.indexOf(biome.levels[0]!);
}

/** The biome with this id. */
export function biomeOf(id: string): BiomeDef {
  return BIOMES.find((b) => b.id === id) ?? BIOMES[0]!;
}
