import type { ImageDef, StackModel } from "../stack/math";
import type { AccessoryId, ArmorId, HeroId, ItemId, SkillId, SwordId } from "../types/shared";

/** Characters, weapons and projectiles: stack strips in public/art, each facing +x at angle 0. */
export const CHARACTER_MODELS = {
  knight: { key: "knight", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  warden: { key: "warden", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  flameDancer: { key: "flameDancer", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  paladin: { key: "paladin", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  stormCaller: { key: "stormCaller", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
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
  sandRaider: { key: "sandRaider", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  scorpion: { key: "scorpion", frameW: 16, frameH: 16, slices: 12, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  dustMage: { key: "dustMage", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  mummy: { key: "mummy", frameW: 24, frameH: 24, slices: 20, legs: { slices: 5, fromX: 0, stridePx: 3 } },
  sandTyrant: { key: "sandTyrant", frameW: 24, frameH: 24, slices: 26, legs: { slices: 6, fromX: 6, stridePx: 3 } },
  skeleton: { key: "skeleton", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  ghoul: { key: "ghoul", frameW: 16, frameH: 16, slices: 12, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  boneArcher: { key: "boneArcher", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  bloatedCorpse: { key: "bloatedCorpse", frameW: 24, frameH: 24, slices: 20, legs: { slices: 5, fromX: 0, stridePx: 3 } },
  boneLich: { key: "boneLich", frameW: 24, frameH: 24, slices: 26, legs: { slices: 6, fromX: 6, stridePx: 3 } },
  beloved: { key: "beloved", frameW: 16, frameH: 16, slices: 18, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  daughterElder: { key: "daughterElder", frameW: 16, frameH: 16, slices: 13, legs: { slices: 3, fromX: 5, stridePx: 1 } },
  daughterYounger: { key: "daughterYounger", frameW: 16, frameH: 16, slices: 11, legs: { slices: 2, fromX: 5, stridePx: 1 } },
  knightKneel: { key: "knightKneel", frameW: 16, frameH: 16, slices: 16 },
  ribbonElder: { key: "ribbonElder", frameW: 16, frameH: 16, slices: 2 },
  ribbonYounger: { key: "ribbonYounger", frameW: 16, frameH: 16, slices: 2 },
  sword: { key: "sword", frameW: 16, frameH: 16, slices: 2 },
  swordThorn: { key: "swordThorn", frameW: 16, frameH: 16, slices: 2 },
  swordKings: { key: "swordKings", frameW: 20, frameH: 20, slices: 2 },
  swordEmber: { key: "swordEmber", frameW: 16, frameH: 16, slices: 2 },
  swordFrost: { key: "swordFrost", frameW: 16, frameH: 16, slices: 2 },
  swordVenom: { key: "swordVenom", frameW: 16, frameH: 16, slices: 2 },
  rock: { key: "rock", frameW: 8, frameH: 8, slices: 4 },
  orb: { key: "orb", frameW: 8, frameH: 8, slices: 6 },
  iceShard: { key: "iceShard", frameW: 8, frameH: 8, slices: 6 },
  snowball: { key: "snowball", frameW: 8, frameH: 8, slices: 4 },
  sandBolt: { key: "sandBolt", frameW: 8, frameH: 8, slices: 4 },
  boneArrow: { key: "boneArrow", frameW: 8, frameH: 8, slices: 4 },
  gravestone: { key: "gravestone", frameW: 16, frameH: 16, slices: 18 },
} as const satisfies Record<string, StackModel>;

/** Icon frames: the first 13 predate the shop expansion (lock is 12); the gear and heroes added by it follow. */
export const CHARACTER_IMAGES = {
  icons: { key: "icons", frameW: 16, frameH: 16, w: 544, h: 16 },
} as const satisfies Record<string, ImageDef>;

/** Frame of the icons image for each thing the shop and HUD show. */
export const ICON = {
  coin: 0,
  potion: 1,
  lock: 12,
  sword: { iron: 2, thorn: 3, kingsbane: 4, ember: 13, frost: 14, venom: 15 },
  /** Tiers 1..3 of the tiered armor. */
  armorTier: [5, 6, 7],
  armor: { coldArmor: 16, poisonArmor: 17, fireArmor: 18 },
  item: { antidote: 19, hotDrink: 20, bomb: 21, tonic: 22 },
  accessory: { swiftBoots: 23, coinRing: 24, iceCleats: 25, warmCharm: 26, lifeAmulet: 27 },
  hero: { knight: 8, warden: 9, flameDancer: 28, paladin: 29, stormCaller: 32 },
  skill: { spinSlash: 10, frostNova: 11, fireRing: 30, holyShield: 31, chainLightning: 33 },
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
