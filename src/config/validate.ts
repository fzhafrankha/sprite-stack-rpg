import type { Balance, EnemyDef, EnemyId, HeroDef, HeroId } from "../types/shared";
import type { HitDef } from "./hit";

// Records, not arrays: the compiler rejects a missing or extra key when a type changes.
const HERO_IDS: Record<HeroId, true> = { knight: true };
const ENEMY_IDS: Record<EnemyId, true> = { grunt: true };
const HERO_FIELDS: Record<keyof HeroDef, true> = {
  maxHp: true,
  speed: true,
  attackDamage: true,
  attackRange: true,
  attackCooldownMs: true,
  dashSpeed: true,
  dashMs: true,
  dashCooldownMs: true,
  skillDamage: true,
  skillRadius: true,
  skillCooldownMs: true,
};
const ENEMY_FIELDS: Record<keyof EnemyDef, true> = {
  maxHp: true,
  speed: true,
  damage: true,
  attackRange: true,
  windupMs: true,
  cooldownMs: true,
  coins: true,
};
const POTION_FIELDS: Record<keyof Balance["potion"], true> = { heal: true, maxCarry: true, start: true };
const HIT_FIELDS: Record<keyof HitDef, true> = {
  stopMs: true,
  knockbackPx: true,
  knockbackMs: true,
  chunkMs: true,
};

function object(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Invalid balance: ${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

function numbers(value: unknown, fields: object, path: string): void {
  const record = object(value, path);
  for (const key of Object.keys(fields)) {
    const n = record[key];
    // maxHp of zero would spawn a dead unit; other values may be zero.
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || (key === "maxHp" && n === 0)) {
      throw new Error(`Invalid balance: ${path}.${key} is ${String(n)}`);
    }
  }
}

function table(value: unknown, ids: object, fields: object, path: string): void {
  const record = object(value, path);
  for (const id of Object.keys(ids)) numbers(record[id], fields, `${path}.${id}`);
}

export function validateBalance(b: unknown): Balance {
  const root = object(b, "balance");
  table(root.heroes, HERO_IDS, HERO_FIELDS, "heroes");
  table(root.enemies, ENEMY_IDS, ENEMY_FIELDS, "enemies");
  numbers(root.potion, POTION_FIELDS, "potion");
  const { potion } = b as Balance;
  if (potion.start > potion.maxCarry) {
    throw new Error(`Invalid balance: potion.start must be at most maxCarry, got ${potion.start}`);
  }
  return b as Balance;
}

export function validateHit(h: unknown): HitDef {
  numbers(h, HIT_FIELDS, "hit");
  const hit = h as HitDef;
  // The push speed divides by it.
  if (hit.knockbackMs === 0) throw new Error("Invalid balance: hit.knockbackMs must be above 0");
  return hit;
}
