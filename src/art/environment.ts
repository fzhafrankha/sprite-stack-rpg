import type { ImageDef, StackModel } from "../stack/math";
import type { BiomeArt, BiomeId } from "../types/level";
import type { Vec } from "../types/shared";

/** Trees, rocks, props and landmarks: stack strips in public/art, each facing +x at angle 0. */
export const ENVIRONMENT_MODELS = {
  wall: { key: "wall", frameW: 16, frameH: 16, slices: 10 },
  treeOak: { key: "treeOak", frameW: 16, frameH: 16, slices: 28 },
  treePine: { key: "treePine", frameW: 16, frameH: 16, slices: 28 },
  stump: { key: "stump", frameW: 16, frameH: 16, slices: 8 },
  boulder: { key: "boulder", frameW: 16, frameH: 16, slices: 10 },
  gate: { key: "gate", frameW: 16, frameH: 16, slices: 14 },
  chest: { key: "chest", frameW: 16, frameH: 16, slices: 10 },
  chestOpen: { key: "chestOpen", frameW: 16, frameH: 16, slices: 10 },
  shrine: { key: "shrine", frameW: 16, frameH: 16, slices: 24 },
  totem: { key: "totem", frameW: 16, frameH: 16, slices: 26 },
  ruin: { key: "ruin", frameW: 24, frameH: 24, slices: 24 },
  elderTree: { key: "elderTree", frameW: 24, frameH: 24, slices: 32 },
  pillar: { key: "pillar", frameW: 16, frameH: 16, slices: 28 },
  torch: { key: "torch", frameW: 16, frameH: 16, slices: 12 },
  cage: { key: "cage", frameW: 16, frameH: 16, slices: 16 },
  treeSnow: { key: "treeSnow", frameW: 16, frameH: 16, slices: 28 },
  treeBare: { key: "treeBare", frameW: 16, frameH: 16, slices: 28 },
  iceBoulder: { key: "iceBoulder", frameW: 16, frameH: 16, slices: 10 },
  cairn: { key: "cairn", frameW: 16, frameH: 16, slices: 26 },
  campfire: { key: "campfire", frameW: 16, frameH: 16, slices: 8 },
  brazier: { key: "brazier", frameW: 16, frameH: 16, slices: 12 },
  cactus: { key: "cactus", frameW: 16, frameH: 16, slices: 28 },
  palm: { key: "palm", frameW: 16, frameH: 16, slices: 28 },
  sandRock: { key: "sandRock", frameW: 16, frameH: 16, slices: 10 },
  obelisk: { key: "obelisk", frameW: 16, frameH: 16, slices: 26 },
  well: { key: "well", frameW: 16, frameH: 16, slices: 8 },
  awning: { key: "awning", frameW: 16, frameH: 16, slices: 12 },
} as const satisfies Record<string, StackModel>;

/**
 * ground/castleGround atlas frames: 0-3 base, 4-5 flowers, 6-7 deep forest fill, 8-23 path autotile
 * (mask N1 E2 S4 W8), 24-25 cliff face, 26-27 stairs, 28-29 bridge h/v, 30-31 chasm lip.
 */
export const ENVIRONMENT_IMAGES = {
  ground: { key: "ground", frameW: 16, frameH: 16, w: 128, h: 64 },
  castleGround: { key: "castleGround", frameW: 16, frameH: 16, w: 128, h: 64 },
  cliff: { key: "cliff", frameW: 16, frameH: 32, w: 48, h: 32 },
  decals: { key: "decals", frameW: 16, frameH: 16, w: 224, h: 16 },
  canopy: { key: "canopy", frameW: 64, frameH: 48, w: 192, h: 48 },
  bgForestFar: { key: "bgForestFar", frameW: 480, frameH: 270, w: 480, h: 270 },
  bgForestMid: { key: "bgForestMid", frameW: 512, frameH: 180, w: 512, h: 180 },
  bgForestNear: { key: "bgForestNear", frameW: 512, frameH: 120, w: 512, h: 120 },
  bgCastleFar: { key: "bgCastleFar", frameW: 480, frameH: 270, w: 480, h: 270 },
  bgCastleMid: { key: "bgCastleMid", frameW: 512, frameH: 180, w: 512, h: 180 },
  mapForest: { key: "mapForest", frameW: 480, frameH: 270, w: 480, h: 270 },
  peaksGround: { key: "peaksGround", frameW: 16, frameH: 16, w: 128, h: 64 },
  iceCliff: { key: "iceCliff", frameW: 16, frameH: 32, w: 48, h: 32 },
  bgPeaksFar: { key: "bgPeaksFar", frameW: 480, frameH: 270, w: 480, h: 270 },
  bgPeaksMid: { key: "bgPeaksMid", frameW: 512, frameH: 180, w: 512, h: 180 },
  bgPeaksNear: { key: "bgPeaksNear", frameW: 512, frameH: 120, w: 512, h: 120 },
  mapPeaks: { key: "mapPeaks", frameW: 480, frameH: 270, w: 480, h: 270 },
  mapCastle: { key: "mapCastle", frameW: 480, frameH: 270, w: 480, h: 270 },
  desertGround: { key: "desertGround", frameW: 16, frameH: 16, w: 128, h: 64 },
  sandCliff: { key: "sandCliff", frameW: 16, frameH: 32, w: 48, h: 32 },
  bgDesertFar: { key: "bgDesertFar", frameW: 480, frameH: 270, w: 480, h: 270 },
  bgDesertMid: { key: "bgDesertMid", frameW: 512, frameH: 180, w: 512, h: 180 },
  bgDesertNear: { key: "bgDesertNear", frameW: 512, frameH: 120, w: 512, h: 120 },
  mapDesert: { key: "mapDesert", frameW: 480, frameH: 270, w: 480, h: 270 },
  /** Ground marks of the hazard zones, one frame per ZoneKind in ZONE_FRAMES order. */
  zones: { key: "zones", frameW: 16, frameH: 16, w: 112, h: 16 },
  /** Weather particles: 0 snowflake, 1 spore, 2 ember, 3 gust streak, 4 sand grain, 5 storm warning chevron (points +x). */
  weather: { key: "weather", frameW: 8, frameH: 8, w: 48, h: 8 },
} as const satisfies Record<string, ImageDef>;

export const BIOME_ART: Record<BiomeId, BiomeArt> = {
  cursedForest: {
    ground: "ground",
    cliff: "cliff",
    trees: ["treeOak", "treePine"],
    boulder: "boulder",
    gate: "gate",
    parallax: [
      { key: "bgForestFar", factor: 0.05, y: 0 },
      { key: "bgForestMid", factor: 0.2, y: 90 },
      { key: "bgForestNear", factor: 0.45, y: 150 },
    ],
    /** The bottom rows of bgForestFar, so the misty depths meet the backdrop. */
    fog: 0x9fbfc4,
    goal: "shrine",
    caged: false,
    aligned: false,
    decals: null,
  },
  frozenPeaks: {
    ground: "peaksGround",
    cliff: "iceCliff",
    trees: ["treeSnow", "treeBare"],
    boulder: "iceBoulder",
    gate: "gate",
    parallax: [
      { key: "bgPeaksFar", factor: 0.05, y: 0 },
      { key: "bgPeaksMid", factor: 0.2, y: 90 },
      { key: "bgPeaksNear", factor: 0.45, y: 150 },
    ],
    /** The bottom rows of bgPeaksFar. */
    fog: 0x4f6a92,
    goal: "shrine",
    caged: false,
    aligned: false,
    /** Bones and dead twigs; the rest are flowers, grass and cursed orbs. */
    decals: [8, 9, 10, 11],
  },
  scorchedDesert: {
    ground: "desertGround",
    cliff: "sandCliff",
    trees: ["cactus", "palm"],
    boulder: "sandRock",
    gate: "gate",
    parallax: [
      { key: "bgDesertFar", factor: 0.05, y: 0 },
      { key: "bgDesertMid", factor: 0.2, y: 90 },
      { key: "bgDesertNear", factor: 0.45, y: 150 },
    ],
    /** The bottom rows of bgDesertFar. */
    fog: 0x6b3f2a,
    goal: "shrine",
    caged: false,
    aligned: false,
    decals: [8, 9, 10, 11],
  },
  castle: {
    ground: "castleGround",
    cliff: "cliff",
    trees: ["pillar"],
    boulder: "boulder",
    gate: "gate",
    parallax: [
      { key: "bgCastleFar", factor: 0.05, y: 0 },
      { key: "bgCastleMid", factor: 0.2, y: 90 },
    ],
    /** The bottom rows of bgCastleFar. */
    fog: 0x3a1c24,
    goal: "cage",
    caged: true,
    aligned: true,
    /** The decals that suit a stone floor; the rest are grass tufts, roots and the like. */
    decals: [8, 9, 12, 13],
  },
};

/**
 * One page of the level map per biome: its picture (480x270) and a button per level, in internal pixels, in play
 * order. The road on each picture runs through its nodes in order. Forest: along the bottom, back along the middle,
 * then up towards the mountains. Peaks: four switchbacks climbing to the summit. The top rows stay clear of the
 * page's buttons, which sit in the upper left (the peaks keep every node at y 78 or below).
 */
export const MAP_PAGES: Record<BiomeId, { image: string; nodes: Vec[] }> = {
  cursedForest: {
    image: "mapForest",
    nodes: [
      { x: 38, y: 226 },
      { x: 104, y: 238 },
      { x: 172, y: 222 },
      { x: 240, y: 236 },
      { x: 308, y: 220 },
      { x: 376, y: 232 },
      { x: 432, y: 186 },
      { x: 388, y: 140 },
      { x: 320, y: 154 },
      { x: 252, y: 136 },
      { x: 184, y: 152 },
      { x: 116, y: 134 },
      { x: 54, y: 100 },
      { x: 116, y: 78 },
      { x: 222, y: 94 },
    ],
  },
  frozenPeaks: {
    image: "mapPeaks",
    nodes: [
      { x: 46, y: 232 },
      { x: 130, y: 240 },
      { x: 214, y: 230 },
      { x: 298, y: 240 },
      { x: 382, y: 232 },
      { x: 440, y: 208 },
      { x: 368, y: 184 },
      { x: 284, y: 192 },
      { x: 200, y: 180 },
      { x: 116, y: 190 },
      { x: 46, y: 160 },
      { x: 124, y: 134 },
      { x: 208, y: 136 },
      { x: 292, y: 130 },
      { x: 376, y: 140 },
      { x: 440, y: 110 },
      { x: 366, y: 84 },
      { x: 282, y: 90 },
      { x: 198, y: 80 },
      { x: 114, y: 86 },
    ],
  },
  scorchedDesert: {
    image: "mapDesert",
    nodes: [
      { x: 46, y: 232 },
      { x: 130, y: 240 },
      { x: 214, y: 230 },
      { x: 298, y: 240 },
      { x: 382, y: 232 },
      { x: 440, y: 208 },
      { x: 368, y: 184 },
      { x: 284, y: 192 },
      { x: 200, y: 180 },
      { x: 116, y: 190 },
      { x: 46, y: 160 },
      { x: 124, y: 134 },
      { x: 208, y: 136 },
      { x: 292, y: 130 },
      { x: 376, y: 140 },
      { x: 440, y: 110 },
      { x: 366, y: 84 },
      { x: 282, y: 90 },
      { x: 198, y: 80 },
      { x: 114, y: 86 },
    ],
  },
  castle: { image: "mapCastle", nodes: [{ x: 240, y: 192 }] },
};
