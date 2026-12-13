import type { ImageDef, StackModel } from "../stack/math";
import type { AccessoryId, ArmorId, HeroId, ItemId, SkillId, SwordId } from "../types/shared";

/** Characters, weapons and projectiles: stack strips in public/art, each facing +x at angle 0. */
export const CHARACTER_MODELS = {
  knight: { key: "knight", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  warden: { key: "warden", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  flameDancer: { key: "flameDancer", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  paladin: { key: "paladin", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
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
  swordEmber: { key: "swordEmber", frameW: 16, frameH: 16, slices: 2 },
  swordFrost: { key: "swordFrost", frameW: 16, frameH: 16, slices: 2 },
  swordVenom: { key: "swordVenom", frameW: 16, frameH: 16, slices: 2 },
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

/** The lock frame; also stands in for an icon not drawn yet. */
const LOCK = 12;

/** Frame of the icons image for each thing the shop and HUD show. */
export const ICON = {
  coin: 0,
  potion: 1,
  lock: LOCK,
  sword: { iron: 2, thorn: 3, kingsbane: 4, ember: LOCK, frost: LOCK, venom: LOCK },
  /** Tiers 1..3 of the tiered armor. */
  armorTier: [5, 6, 7],
  armor: { coldArmor: LOCK, poisonArmor: LOCK, fireArmor: LOCK },
  item: { antidote: LOCK, hotDrink: LOCK, bomb: LOCK, tonic: LOCK },
  accessory: { swiftBoots: LOCK, coinRing: LOCK, iceCleats: LOCK, warmCharm: LOCK, lifeAmulet: LOCK },
  hero: { knight: 8, warden: 9, flameDancer: LOCK, paladin: LOCK },
  skill: { spinSlash: 10, frostNova: 11, fireRing: LOCK, holyShield: LOCK },
} as const satisfies {
  coin: number;
  potion: number;
  lock: number;
  sword: Record<SwordId, number>;
  armorTier: readonly [number, number, number];
  armor: Record<ArmorId, number>;
  item: Record<ItemId, number>;
  accessory: Record<AccessoryId, number>;
  hero: Record<HeroId, number>;
  skill: Record<SkillId, number>;
};
