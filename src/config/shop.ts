import type { BiomeId } from "../types/level";
import { MODELS, type ModelName } from "../stack/models";
import type { AccessoryId, ArmorId, HeroDef, HeroId, ItemId, ResistId, SkillId, SwordEffect, SwordId } from "../types/shared";
import { numbers, oneOf, validateHeroes, validatePotion } from "./validate";

/** One value per tier, 0..3. */
export type PerTier = readonly [number, number, number, number];
/** The price of reaching tier 1, 2 and 3. */
export type UpgradeCosts = readonly [number, number, number];

export interface SwordDef {
  /** 0 for a sword owned from the start. */
  price: number;
  damage: PerTier;
  upgrade: UpgradeCosts;
  /** Sold once this many levels are cleared. */
  unlockLevel: number;
  model: ModelName;
  /** What each hit leaves on the enemy; enemy tick numbers are ENEMY_STATUS. */
  onHit?: SwordEffect;
  /** Share of the normal knockback a sword blow gives; missing is 1. */
  knockbackMul?: number;
  /** Every n-th landed blow strikes twice. */
  doubleEvery?: number;
  /** Sword blows on a boss deal this many times the damage. */
  bossMul?: number;
}

/** Worn instead of the tiered armor: fixed protection plus one resistance. */
export interface ArmorDef {
  price: number;
  unlockLevel: number;
  damageTakenMul: number;
  resist: ResistId;
  /** A second status it holds off just as well. */
  alsoResist?: ResistId;
  /** Share of that status's effect still suffered. */
  resistMul: number;
}

/** Plus each item's own effect numbers. */
export interface ItemDef {
  price: number;
  maxCarry: number;
  unlockLevel: number;
  [effect: string]: number;
}

/** Every field is optional; a missing one changes nothing. */
export interface AccessoryDef {
  price: number;
  unlockLevel: number;
  speedMul?: number;
  coinMul?: number;
  slideMul?: number;
  resist?: ResistId;
  resistMul?: number;
  maxHpBonus?: number;
}

export interface SkillDef {
  damage: PerTier;
  radius: PerTier;
  cooldownMs: PerTier;
  /** Speed share of a slowed enemy; 1 means the skill does not slow. */
  slowMul: number;
  slowMs: PerTier;
  /** Burn left on every enemy hit (fire ring). */
  burnMs: PerTier;
  /** HP the hero heals on cast, and how long every hit on the hero is blocked (paladin's shield). */
  heal: PerTier;
  shieldMs: PerTier;
  /** Freeze (nova) or stun (chain): a held enemy neither moves nor attacks. Bosses cap it (ENEMY_STATUS). */
  holdMs: PerTier;
  /** Chain lightning only: radius is the first strike's reach, then this many jumps of jumpRange px. */
  jumps: number;
  jumpRange: number;
}

const NONE: PerTier = [0, 0, 0, 0];
/** The fields a skill without a hold or a jump leaves at nothing. */
const NO_HOLD = { holdMs: NONE, jumps: 0, jumpRange: 0 };

const HERO_BASE = {
  attackRange: 28,
  attackCooldownMs: 400,
  dashSpeed: 260,
  dashMs: 160,
  dashCooldownMs: 900,
};

export const HEROES: Record<HeroId, HeroDef> = validateHeroes({
  knight: { ...HERO_BASE, maxHp: 100, speed: 90, skill: "spinSlash", model: "knight" },
  warden: { ...HERO_BASE, maxHp: 85, speed: 96, skill: "frostNova", model: "warden" },
  flameDancer: { ...HERO_BASE, maxHp: 80, speed: 100, skill: "fireRing", model: "flameDancer" },
  paladin: { ...HERO_BASE, maxHp: 115, speed: 84, skill: "holyShield", model: "paladin" },
  stormCaller: { ...HERO_BASE, maxHp: 80, speed: 98, skill: "chainLightning", model: "stormCaller" },
});

export const SWORDS: Record<SwordId, SwordDef> = {
  iron: { price: 0, damage: [20, 23, 26, 30], upgrade: [40, 80, 130], unlockLevel: 0, model: "sword", knockbackMul: 1.8 },
  thorn: { price: 150, damage: [22, 25, 28, 32], upgrade: [60, 140, 240], unlockLevel: 0, model: "swordThorn", doubleEvery: 3 },
  kingsbane: { price: 900, damage: [30, 34, 39, 44], upgrade: [250, 500, 900], unlockLevel: 8, model: "swordKings", bossMul: 1.2 },
  venom: { price: 300, damage: [24, 28, 32, 37], upgrade: [120, 280, 480], unlockLevel: 4, model: "swordVenom", onHit: { status: "poison", ms: 3000 } },
  ember: { price: 450, damage: [27, 31, 36, 41], upgrade: [150, 350, 600], unlockLevel: 8, model: "swordEmber", onHit: { status: "burn", ms: 2000 } },
  frost: { price: 600, damage: [30, 35, 40, 46], upgrade: [200, 450, 800], unlockLevel: 15, model: "swordFrost", onHit: { status: "slow", ms: 1500 } },
};

/** Tier 0 is no armor; price[i] buys tier i + 1, in order. */
export const ARMOR: { damageTakenMul: PerTier; price: UpgradeCosts } = {
  damageTakenMul: [1, 0.88, 0.76, 0.64],
  price: [90, 300, 1200],
};

export const ARMORS: Record<ArmorId, ArmorDef> = {
  poisonArmor: { price: 250, unlockLevel: 3, damageTakenMul: 0.85, resist: "poison", resistMul: 0.25 },
  fireArmor: { price: 350, unlockLevel: 8, damageTakenMul: 0.82, resist: "burn", alsoResist: "heat", resistMul: 0.25 },
  coldArmor: { price: 450, unlockLevel: 15, damageTakenMul: 0.8, resist: "cold", resistMul: 0.25 },
};

/** Effects: an antidote cures poison and burn; a hot drink empties the cold meter and holds it for warmMs. */
export const ITEMS = {
  antidote: { price: 12, maxCarry: 5, unlockLevel: 0 },
  hotDrink: { price: 15, maxCarry: 5, unlockLevel: 15, warmMs: 15000 },
  bomb: { price: 25, maxCarry: 5, unlockLevel: 3, damage: 60, radius: 56 },
  tonic: { price: 30, maxCarry: 3, unlockLevel: 6, damageMul: 1.5, durationMs: 10000 },
} as const satisfies Record<ItemId, ItemDef>;

export const ACCESSORIES: Record<AccessoryId, AccessoryDef> = {
  swiftBoots: { price: 200, unlockLevel: 2, speedMul: 1.1 },
  coinRing: { price: 300, unlockLevel: 4, coinMul: 1.2 },
  iceCleats: { price: 250, unlockLevel: 15, slideMul: 0 },
  warmCharm: { price: 300, unlockLevel: 15, resist: "cold", resistMul: 0.5 },
  lifeAmulet: { price: 500, unlockLevel: 10, maxHpBonus: 20 },
};

export const SKILLS: Record<SkillId, SkillDef> = {
  spinSlash: {
    damage: [35, 45, 55, 70],
    radius: [48, 52, 56, 62],
    cooldownMs: [5000, 4600, 4200, 3600],
    slowMul: 1,
    slowMs: NONE,
    burnMs: NONE,
    heal: NONE,
    shieldMs: NONE,
    ...NO_HOLD,
  },
  frostNova: {
    damage: [25, 32, 40, 50],
    radius: [56, 60, 66, 72],
    cooldownMs: [6000, 5600, 5200, 4600],
    slowMul: 0.5,
    slowMs: [2000, 2400, 2800, 3200],
    burnMs: NONE,
    heal: NONE,
    shieldMs: NONE,
    ...NO_HOLD,
    holdMs: [800, 950, 1100, 1300],
  },
  fireRing: {
    damage: [20, 26, 32, 40],
    radius: [60, 64, 70, 76],
    cooldownMs: [6500, 6000, 5500, 4800],
    slowMul: 1,
    slowMs: NONE,
    burnMs: [2000, 2500, 3000, 3500],
    heal: NONE,
    shieldMs: NONE,
    ...NO_HOLD,
  },
  holyShield: {
    damage: NONE,
    radius: [40, 40, 40, 40],
    cooldownMs: [9000, 8500, 8000, 7000],
    slowMul: 1,
    slowMs: NONE,
    burnMs: NONE,
    heal: [15, 20, 25, 32],
    shieldMs: [1000, 1200, 1400, 1800],
    ...NO_HOLD,
  },
  chainLightning: {
    damage: [30, 38, 47, 58],
    radius: [80, 84, 90, 96],
    cooldownMs: [5500, 5100, 4700, 4100],
    slowMul: 1,
    slowMs: NONE,
    burnMs: NONE,
    heal: NONE,
    shieldMs: NONE,
    holdMs: [400, 500, 600, 700],
    jumps: 3,
    jumpRange: 56,
  },
};

export const PRICES: { heroes: Record<HeroId, number>; skillUpgrade: UpgradeCosts } = {
  heroes: { knight: 0, warden: 1600, flameDancer: 1800, paladin: 2200, stormCaller: 2000 },
  skillUpgrade: [150, 400, 900],
};

export const POTION = { ...validatePotion({ heal: 40, maxCarry: 3, start: 1 }), price: 15 };

/** A chest pays chestCoinsAt(level index, its biome); a crypt chest pays less, to keep a first clear under 90% of the shop. Assist mode multiplies damage taken. */
export const ECONOMY = { chestCoins: 16, chestCoinsPerLevel: 4, chestCoinsMax: 48, assistDamageMul: 0.5 };

/** What a fresh chest pays in level `index` (0-based): it grows with the journey up to chestCoinsMax. */
const CHEST_COINS_BY_BIOME: Partial<Record<BiomeId, number>> = { sunkenCrypt: 9 };
numbers(CHEST_COINS_BY_BIOME, CHEST_COINS_BY_BIOME, "chestCoinsByBiome");
export const chestCoinsAt = (index: number, biome: BiomeId): number =>
  CHEST_COINS_BY_BIOME[biome] ?? Math.min(ECONOMY.chestCoinsMax, ECONOMY.chestCoins + ECONOMY.chestCoinsPerLevel * index);

const list = (value: readonly number[], length: number, path: string): void => {
  if (value.length !== length) throw new Error(`Invalid balance: ${path} needs ${length} values`);
  numbers({ ...value }, { ...value }, path);
};
for (const [id, sword] of Object.entries(SWORDS)) {
  const { price, unlockLevel, knockbackMul, doubleEvery, bossMul } = sword;
  const counts = JSON.parse(JSON.stringify({ price, unlockLevel, knockbackMul, doubleEvery, bossMul })) as object;
  numbers(sword, counts, `swords.${id}`);
  list(sword.damage, 4, `swords.${id}.damage`);
  list(sword.upgrade, 3, `swords.${id}.upgrade`);
  oneOf(sword.model, MODELS, `swords.${id}.model`);
  if (sword.onHit) {
    oneOf(sword.onHit.status, { burn: 1, poison: 1, slow: 1 }, `swords.${id}.onHit.status`);
    numbers(sword.onHit, { ms: true }, `swords.${id}.onHit`);
  }
}
const RESISTS: Record<ResistId, true> = { cold: true, poison: true, burn: true, heat: true };
/** A multiplier that only ever helps the hero: 0..1. */
const share = (n: number, path: string): void => {
  if (!(n >= 0 && n <= 1)) throw new Error(`Invalid balance: ${path} must be 0..1, got ${n}`);
};
for (const [id, armor] of Object.entries(ARMORS)) {
  numbers(armor, { price: true, unlockLevel: true, damageTakenMul: true, resistMul: true }, `armors.${id}`);
  oneOf(armor.resist, RESISTS, `armors.${id}.resist`);
  if ("alsoResist" in armor) oneOf(armor.alsoResist, RESISTS, `armors.${id}.alsoResist`);
  share(armor.damageTakenMul, `armors.${id}.damageTakenMul`);
  share(armor.resistMul, `armors.${id}.resistMul`);
}
for (const [id, item] of Object.entries(ITEMS)) {
  numbers(item, item, `items.${id}`);
  if (item.maxCarry < 1) throw new Error(`Invalid balance: items.${id}.maxCarry must be at least 1`);
}
for (const [id, acc] of Object.entries(ACCESSORIES)) {
  const { resist, ...counts } = acc;
  numbers(acc, counts, `accessories.${id}`);
  if (resist !== undefined) oneOf(acc.resist, RESISTS, `accessories.${id}.resist`);
  for (const key of ["slideMul", "resistMul"] as const) if (acc[key] !== undefined) share(acc[key], `accessories.${id}.${key}`);
}
list(ARMOR.damageTakenMul, 4, "armor.damageTakenMul");
list(ARMOR.price, 3, "armor.price");
for (const [id, skill] of Object.entries(SKILLS)) {
  numbers(skill, { slowMul: true, jumps: true, jumpRange: true }, `skills.${id}`);
  share(skill.slowMul, `skills.${id}.slowMul`);
  for (const key of ["damage", "radius", "cooldownMs", "slowMs", "burnMs", "heal", "shieldMs", "holdMs"] as const) list(skill[key], 4, `skills.${id}.${key}`);
}
numbers(PRICES.heroes, PRICES.heroes, "prices.heroes");
list(PRICES.skillUpgrade, 3, "prices.skillUpgrade");
numbers(POTION, { price: true }, "potion");
numbers(ECONOMY, ECONOMY, "economy");
