import type { ImageDef, StackModel } from "../stack/math";

/** Characters, weapons and projectiles: stack strips in public/art, each facing +x at angle 0. */
export const CHARACTER_MODELS = {
  knight: { key: "knight", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  warden: { key: "warden", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  goblin: { key: "goblin", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  slinger: { key: "slinger", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  brute: { key: "brute", frameW: 24, frameH: 24, slices: 20, legs: { slices: 5, fromX: 0, stridePx: 3 } },
  runner: { key: "runner", frameW: 16, frameH: 16, slices: 12, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  goblinKing: { key: "goblinKing", frameW: 24, frameH: 24, slices: 26, legs: { slices: 6, fromX: 6, stridePx: 3 } },
  monsterLord: { key: "monsterLord", frameW: 24, frameH: 24, slices: 32, legs: { slices: 7, fromX: 6, stridePx: 3 } },
  frostImp: { key: "frostImp", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  iceShaman: { key: "iceShaman", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  yeti: { key: "yeti", frameW: 24, frameH: 24, slices: 20, legs: { slices: 5, fromX: 0, stridePx: 3 } },
  snowWolf: { key: "snowWolf", frameW: 16, frameH: 16, slices: 12, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  frostGiant: { key: "frostGiant", frameW: 24, frameH: 24, slices: 26, legs: { slices: 6, fromX: 6, stridePx: 3 } },
  beloved: { key: "beloved", frameW: 16, frameH: 16, slices: 18, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  daughterElder: { key: "daughterElder", frameW: 16, frameH: 16, slices: 13, legs: { slices: 3, fromX: 5, stridePx: 1 } },
  daughterYounger: { key: "daughterYounger", frameW: 16, frameH: 16, slices: 11, legs: { slices: 2, fromX: 5, stridePx: 1 } },
  knightKneel: { key: "knightKneel", frameW: 16, frameH: 16, slices: 16 },
  ribbonElder: { key: "ribbonElder", frameW: 16, frameH: 16, slices: 2 },
  ribbonYounger: { key: "ribbonYounger", frameW: 16, frameH: 16, slices: 2 },
  sword: { key: "sword", frameW: 16, frameH: 16, slices: 2 },
  swordThorn: { key: "swordThorn", frameW: 16, frameH: 16, slices: 2 },
  swordKings: { key: "swordKings", frameW: 16, frameH: 16, slices: 2 },
  rock: { key: "rock", frameW: 8, frameH: 8, slices: 4 },
  orb: { key: "orb", frameW: 8, frameH: 8, slices: 6 },
  iceShard: { key: "iceShard", frameW: 8, frameH: 8, slices: 6 },
  snowball: { key: "snowball", frameW: 8, frameH: 8, slices: 4 },
  gravestone: { key: "gravestone", frameW: 16, frameH: 16, slices: 18 },
} as const satisfies Record<string, StackModel>;

/** Icon frames: coin, potion, 3 swords, 3 armors, 2 portraits, 2 skills, lock. */
export const CHARACTER_IMAGES = {
  icons: { key: "icons", frameW: 16, frameH: 16, w: 208, h: 16 },
} as const satisfies Record<string, ImageDef>;
