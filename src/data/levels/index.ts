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
import { peaks01 } from "./peaks01";
import { peaks02 } from "./peaks02";
import { peaks03 } from "./peaks03";
import { peaks04 } from "./peaks04";
import { peaks05 } from "./peaks05";
import { peaks06 } from "./peaks06";
import { peaks07 } from "./peaks07";
import { peaks08 } from "./peaks08";
import { peaks09 } from "./peaks09";
import { peaks10 } from "./peaks10";
import { peaks11 } from "./peaks11";
import { peaks12 } from "./peaks12";
import { peaks13 } from "./peaks13";
import { peaks14 } from "./peaks14";
import { peaks15 } from "./peaks15";
import { peaks16 } from "./peaks16";
import { peaks17 } from "./peaks17";
import { peaks18 } from "./peaks18";
import { peaks19 } from "./peaks19";
import { peaks20 } from "./peaks20";
import { desert01 } from "./desert01";
import { desert02 } from "./desert02";
import { desert03 } from "./desert03";
import { desert04 } from "./desert04";
import { desert05 } from "./desert05";
import { desert06 } from "./desert06";
import { desert07 } from "./desert07";
import { desert08 } from "./desert08";
import { desert09 } from "./desert09";
import { desert10 } from "./desert10";
import { desert11 } from "./desert11";
import { desert12 } from "./desert12";
import { desert13 } from "./desert13";
import { desert14 } from "./desert14";
import { desert15 } from "./desert15";
import { desert16 } from "./desert16";
import { desert17 } from "./desert17";
import { desert18 } from "./desert18";
import { desert19 } from "./desert19";
import { desert20 } from "./desert20";
import { crypt01 } from "./crypt01";
import { crypt02 } from "./crypt02";
import { crypt03 } from "./crypt03";
import { crypt04 } from "./crypt04";
import { crypt05 } from "./crypt05";
import { crypt06 } from "./crypt06";
import { crypt07 } from "./crypt07";
import { crypt08 } from "./crypt08";
import { crypt09 } from "./crypt09";
import { crypt10 } from "./crypt10";
import { crypt11 } from "./crypt11";
import { crypt12 } from "./crypt12";
import { crypt13 } from "./crypt13";
import { crypt14 } from "./crypt14";
import { crypt15 } from "./crypt15";
import { crypt16 } from "./crypt16";
import { crypt17 } from "./crypt17";
import { crypt18 } from "./crypt18";
import { crypt19 } from "./crypt19";
import { crypt20 } from "./crypt20";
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
    kidnaps: ["kidnap1", "kidnap2", "kidnap3"],
    objective: "Reach the shrine",
    ambient: null,
    relief: [],
    weather: "spores",
    zones: ["cursedPool"],
    landmarks: true,
    flowers: true,
  },
  {
    id: "frozenPeaks",
    name: "Frozen Peaks",
    levels: [
      peaks01, peaks02, peaks03, peaks04, peaks05,
      peaks06, peaks07, peaks08, peaks09, peaks10,
      peaks11, peaks12, peaks13, peaks14, peaks15,
      peaks16, peaks17, peaks18, peaks19, peaks20,
    ],
    track: "peaks",
    intro: "toPeaks",
    kidnaps: ["peaksKidnap1", "peaksKidnap2", "peaksKidnap3"],
    objective: "Reach the shrine",
    ambient: "cold",
    relief: ["campfire"],
    weather: "snow",
    zones: ["icePatch", "campfire"],
    landmarks: true,
    flowers: false,
  },
  {
    id: "scorchedDesert",
    name: "Scorched Desert",
    levels: [
      desert01, desert02, desert03, desert04, desert05,
      desert06, desert07, desert08, desert09, desert10,
      desert11, desert12, desert13, desert14, desert15,
      desert16, desert17, desert18, desert19, desert20,
    ],
    track: "desert",
    intro: "toDesert",
    kidnaps: ["desertKidnap1", "desertKidnap2", "desertKidnap3"],
    objective: "Reach the shrine",
    ambient: "heat",
    relief: ["oasis", "shade"],
    weather: "sandstorm",
    zones: ["quicksand", "oasis", "shade"],
    landmarks: true,
    flowers: false,
  },
  {
    id: "sunkenCrypt",
    name: "Sunken Crypt",
    levels: [
      crypt01, crypt02, crypt03, crypt04, crypt05,
      crypt06, crypt07, crypt08, crypt09, crypt10,
      crypt11, crypt12, crypt13, crypt14, crypt15,
      crypt16, crypt17, crypt18, crypt19, crypt20,
    ],
    track: "crypt",
    intro: "toCrypt",
    kidnaps: ["cryptKidnap1", "cryptKidnap2", "cryptKidnap3"],
    objective: "Reach the shrine",
    ambient: "dark",
    relief: ["lantern"],
    weather: "mist",
    zones: ["grasp", "lantern"],
    landmarks: true,
    flowers: false,
  },
  {
    id: "castle",
    name: "Castle",
    levels: [castle],
    track: "castle",
    intro: "toCastle",
    kidnaps: [],
    objective: "Reach the cage",
    ambient: null,
    relief: [],
    weather: "embers",
    zones: ["brazierFire"],
    landmarks: false,
    flowers: false,
  },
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
