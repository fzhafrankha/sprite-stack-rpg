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
    fog: 0x2b3a4a,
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
    fog: 0x3a1c24,
  },
};

/** Level buttons on mapForest, in internal pixels: forest-01 .. forest-15, then the castle. */
// shortcut: placeholder diagonal, closer than 40 px; the map art sets the real points.
export const MAP_NODES: Vec[] = Array.from({ length: 16 }, (_, i) => ({ x: 40 + i * 26, y: 230 - i * 12 }));
