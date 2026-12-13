import { MODELS, type ModelName } from "../stack/models";
import type { HeroDef, HeroId, SkillId, SwordId } from "../types/shared";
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
}

export interface SkillDef {
  damage: PerTier;
  radius: PerTier;
  cooldownMs: PerTier;
  /** Speed share of a slowed enemy; 1 means the skill does not slow. */
  slowMul: number;
  slowMs: PerTier;
}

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
});

export const SWORDS: Record<SwordId, SwordDef> = {
  iron: { price: 0, damage: [20, 23, 26, 30], upgrade: [40, 80, 130], unlockLevel: 0, model: "sword" },
  thorn: { price: 150, damage: [26, 30, 34, 39], upgrade: [60, 140, 240], unlockLevel: 0, model: "swordThorn" },
  kingsbane: { price: 900, damage: [34, 39, 45, 52], upgrade: [250, 500, 900], unlockLevel: 8, model: "swordKings" },
};

/** Tier 0 is no armor; price[i] buys tier i + 1, in order. */
export const ARMOR: { damageTakenMul: PerTier; price: UpgradeCosts } = {
  damageTakenMul: [1, 0.88, 0.76, 0.64],
  price: [90, 300, 1200],
};

export const SKILLS: Record<SkillId, SkillDef> = {
  spinSlash: {
    damage: [35, 45, 55, 70],
    radius: [48, 52, 56, 62],
    cooldownMs: [5000, 4600, 4200, 3600],
    slowMul: 1,
    slowMs: [0, 0, 0, 0],
  },
  frostNova: {
    damage: [25, 32, 40, 50],
    radius: [56, 60, 66, 72],
    cooldownMs: [6000, 5600, 5200, 4600],
    slowMul: 0.5,
    slowMs: [2000, 2400, 2800, 3200],
  },
};

export const PRICES: { heroes: Record<HeroId, number>; skillUpgrade: UpgradeCosts } = {
  heroes: { knight: 0, warden: 900 },
  skillUpgrade: [150, 400, 900],
};

export const POTION = { ...validatePotion({ heal: 40, maxCarry: 3, start: 1 }), price: 15 };

/** A chest pays chestCoinsAt(level index). Assist mode multiplies damage taken. */
export const ECONOMY = { chestCoins: 8, chestCoinsPerLevel: 2, chestCoinsMax: 24, assistDamageMul: 0.5 };

/** What a fresh chest pays in level `index` (0-based): it grows with the journey up to chestCoinsMax. */
export const chestCoinsAt = (index: number): number => Math.min(ECONOMY.chestCoinsMax, ECONOMY.chestCoins + ECONOMY.chestCoinsPerLevel * index);

const list = (value: readonly number[], length: number, path: string): void => {
  if (value.length !== length) throw new Error(`Invalid balance: ${path} needs ${length} values`);
  numbers({ ...value }, { ...value }, path);
};
for (const [id, sword] of Object.entries(SWORDS)) {
  numbers(sword, { price: true, unlockLevel: true }, `swords.${id}`);
  list(sword.damage, 4, `swords.${id}.damage`);
  list(sword.upgrade, 3, `swords.${id}.upgrade`);
  oneOf(sword.model, MODELS, `swords.${id}.model`);
}
list(ARMOR.damageTakenMul, 4, "armor.damageTakenMul");
list(ARMOR.price, 3, "armor.price");
for (const [id, skill] of Object.entries(SKILLS)) {
  numbers(skill, { slowMul: true }, `skills.${id}`);
  for (const key of ["damage", "radius", "cooldownMs", "slowMs"] as const) list(skill[key], 4, `skills.${id}.${key}`);
}
numbers(PRICES.heroes, PRICES.heroes, "prices.heroes");
list(PRICES.skillUpgrade, 3, "prices.skillUpgrade");
numbers(POTION, { price: true }, "potion");
numbers(ECONOMY, ECONOMY, "economy");
