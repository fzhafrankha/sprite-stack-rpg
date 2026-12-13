import { MODELS } from "../stack/models";
import type { Balance, Behavior, EnemyDef, EnemyId, HeroDef, HeroId, SkillId } from "../types/shared";
import type { StatusId } from "../types/status";
import type { HitDef } from "./hit";

// Records, not arrays: the compiler rejects a missing or extra key when a type changes.
const HERO_IDS: Record<HeroId, true> = { knight: true, warden: true, flameDancer: true, paladin: true, stormCaller: true };
const ENEMY_IDS: Record<EnemyId, true> = {
  grunt: true,
  slinger: true,
  brute: true,
  runner: true,
  goblinKing: true,
  frostImp: true,
  iceShaman: true,
  yeti: true,
  snowWolf: true,
  frostGiant: true,
  sandRaider: true,
  scorpion: true,
  dustMage: true,
  mummy: true,
  sandTyrant: true,
  skeleton: true,
  ghoul: true,
  boneArcher: true,
  bloatedCorpse: true,
  boneLich: true,
  monsterLord: true,
};
const BEHAVIORS: Record<Behavior, true> = {
  melee: true,
  ranged: true,
  slam: true,
  lunge: true,
  boss: true,
};
// A hit cannot inflict cold, heat or dark (a biome's ambient) or root (the hands' alone).
const INFLICTS: Record<Exclude<StatusId, "cold" | "heat" | "dark" | "root">, true> = { poison: true, burn: true, slow: true };
const SKILL_IDS: Record<SkillId, true> = { spinSlash: true, frostNova: true, fireRing: true, holyShield: true, chainLightning: true };
const HERO_FIELDS: Record<Exclude<keyof HeroDef, "skill" | "model">, true> = {
  maxHp: true,
  speed: true,
  attackRange: true,
  attackCooldownMs: true,
  dashSpeed: true,
  dashMs: true,
  dashCooldownMs: true,
};
const ENEMY_FIELDS: Record<Exclude<keyof EnemyDef, "behavior" | "model" | "inflicts">, true> = {
  maxHp: true,
  speed: true,
  damage: true,
  attackRange: true,
  windupMs: true,
  cooldownMs: true,
  coins: true,
  bodyPx: true,
  knockbackMul: true,
  keepAwayPx: true,
  projectileSpeed: true,
  aoeRadius: true,
  lungeSpeed: true,
  puddleMs: true,
};
const POTION_FIELDS: Record<keyof Balance["potion"], true> = { heal: true, maxCarry: true, start: true };
const HIT_FIELDS: Record<keyof HitDef, true> = {
  stopMs: true,
  knockbackPx: true,
  knockbackMs: true,
  chunkMs: true,
};

export function object(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Invalid balance: ${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

/** Every key of `fields` must be a finite number >= 0 in `value`; maxHp must be above 0. */
export function numbers(value: unknown, fields: object, path: string): void {
  const record = object(value, path);
  for (const key of Object.keys(fields)) {
    const n = record[key];
    // maxHp of zero would spawn a dead unit; other values may be zero.
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || (key === "maxHp" && n === 0)) {
      throw new Error(`Invalid balance: ${path}.${key} is ${String(n)}`);
    }
  }
}

/** `value` must be one of the keys of `allowed`. */
export function oneOf<K extends string>(value: unknown, allowed: Record<K, unknown>, path: string): K {
  if (typeof value !== "string" || !Object.hasOwn(allowed, value)) {
    throw new Error(`Invalid balance: ${path} is ${String(value)}`);
  }
  return value as K;
}

function table(value: unknown, ids: object, check: (entry: unknown, path: string) => void, path: string): void {
  const record = object(value, path);
  for (const id of Object.keys(ids)) check(record[id], `${path}.${id}`);
}

export function validateHeroes(h: unknown): Record<HeroId, HeroDef> {
  table(
    h,
    HERO_IDS,
    (entry, path) => {
      numbers(entry, HERO_FIELDS, path);
      const hero = object(entry, path);
      oneOf(hero.skill, SKILL_IDS, `${path}.skill`);
      oneOf(hero.model, MODELS, `${path}.model`);
    },
    "heroes",
  );
  return h as Record<HeroId, HeroDef>;
}

export function validateEnemies(e: unknown): Record<EnemyId, EnemyDef> {
  table(
    e,
    ENEMY_IDS,
    (entry, path) => {
      numbers(entry, ENEMY_FIELDS, path);
      const enemy = object(entry, path);
      oneOf(enemy.behavior, BEHAVIORS, `${path}.behavior`);
      oneOf(enemy.model, MODELS, `${path}.model`);
      if (enemy.inflicts !== undefined) oneOf(enemy.inflicts, INFLICTS, `${path}.inflicts`);
      if (enemy.bodyPx === 0) throw new Error(`Invalid balance: ${path}.bodyPx must be above 0`);
    },
    "enemies",
  );
  return e as Record<EnemyId, EnemyDef>;
}

export function validatePotion(p: unknown): Balance["potion"] {
  numbers(p, POTION_FIELDS, "potion");
  const potion = p as Balance["potion"];
  if (potion.start > potion.maxCarry) {
    throw new Error(`Invalid balance: potion.start must be at most maxCarry, got ${potion.start}`);
  }
  return potion;
}

export function validateBalance(b: unknown): Balance {
  const root = object(b, "balance");
  validateHeroes(root.heroes);
  validateEnemies(root.enemies);
  validatePotion(root.potion);
  return b as Balance;
}

export function validateHit(h: unknown): HitDef {
  numbers(h, HIT_FIELDS, "hit");
  const hit = h as HitDef;
  // The push speed divides by it.
  if (hit.knockbackMs === 0) throw new Error("Invalid balance: hit.knockbackMs must be above 0");
  return hit;
}
