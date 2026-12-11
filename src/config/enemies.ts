import type { AttackDef, BossDef } from "../game/enemies/types";
import type { EnemyDef, EnemyId } from "../types/shared";
import { numbers, object, validateEnemies } from "./validate";

const BASE = { keepAwayPx: 0, projectileSpeed: 0, aoeRadius: 0, lungeSpeed: 0 };

// shortcut: only the grunt is tuned; the others are stand-ins until the combat stream sets them.
export const ENEMIES: Record<EnemyId, EnemyDef> = validateEnemies({
  grunt: {
    ...BASE,
    maxHp: 40,
    speed: 45,
    damage: 10,
    attackRange: 18,
    windupMs: 500,
    cooldownMs: 1200,
    coins: 5,
    behavior: "melee",
    model: "goblin",
    bodyPx: 10,
    knockbackMul: 1,
  },
  slinger: {
    ...BASE,
    maxHp: 28,
    speed: 40,
    damage: 8,
    attackRange: 110,
    windupMs: 650,
    cooldownMs: 1600,
    coins: 6,
    behavior: "ranged",
    model: "slinger",
    bodyPx: 10,
    knockbackMul: 1,
    keepAwayPx: 70,
    projectileSpeed: 120,
  },
  brute: {
    ...BASE,
    maxHp: 120,
    speed: 30,
    damage: 22,
    attackRange: 24,
    windupMs: 900,
    cooldownMs: 1800,
    coins: 14,
    behavior: "slam",
    model: "brute",
    bodyPx: 16,
    knockbackMul: 0.25,
    aoeRadius: 28,
  },
  runner: {
    ...BASE,
    maxHp: 22,
    speed: 80,
    damage: 7,
    attackRange: 16,
    windupMs: 350,
    cooldownMs: 900,
    coins: 4,
    behavior: "lunge",
    model: "runner",
    bodyPx: 10,
    knockbackMul: 1,
    lungeSpeed: 200,
  },
  goblinKing: {
    ...BASE,
    maxHp: 900,
    speed: 38,
    damage: 20,
    attackRange: 24,
    windupMs: 800,
    cooldownMs: 1400,
    coins: 120,
    behavior: "goblinKing",
    model: "goblinKing",
    bodyPx: 18,
    knockbackMul: 0,
  },
  monsterLord: {
    ...BASE,
    maxHp: 1600,
    speed: 44,
    damage: 24,
    attackRange: 24,
    windupMs: 800,
    cooldownMs: 1400,
    coins: 300,
    behavior: "monsterLord",
    model: "monsterLord",
    bodyPx: 18,
    knockbackMul: 0,
  },
});

const ATTACK: AttackDef = { windupMs: 800, cooldownMs: 1200, damage: 20, radius: 0, length: 0, count: 0, speed: 0, maxAlive: 0 };

/** Boss patterns: the phase in force is the last whose hpBelow the boss has reached. */
export const BOSSES: Record<"goblinKing" | "monsterLord", BossDef> = validateBosses({
  goblinKing: {
    phases: [
      { hpBelow: 1, windupMul: 1, speedMul: 1, attacks: ["slam", "charge"] },
      { hpBelow: 0.66, windupMul: 1, speedMul: 1, attacks: ["slam", "charge", "summon", "volley"] },
      { hpBelow: 0.33, windupMul: 0.8, speedMul: 1.15, attacks: ["slam", "charge", "summon", "volley"] },
    ],
    attacks: {
      slam: { ...ATTACK, radius: 36 },
      charge: { ...ATTACK, length: 120, speed: 220 },
      summon: { ...ATTACK, count: 2, maxAlive: 4 },
      volley: { ...ATTACK, count: 3, speed: 120, damage: 10 },
    },
    invulnerableMs: 1500,
  },
  monsterLord: {
    phases: [
      { hpBelow: 1, windupMul: 1, speedMul: 1, attacks: ["cleave", "orbRing"] },
      { hpBelow: 0.66, windupMul: 0.9, speedMul: 1.1, attacks: ["cleave", "orbRing", "shockLine"] },
      { hpBelow: 0.33, windupMul: 0.8, speedMul: 1.2, attacks: ["cleave", "orbRing", "shockLine", "fireField"] },
    ],
    attacks: {
      cleave: { ...ATTACK, radius: 30 },
      orbRing: { ...ATTACK, count: 8, speed: 90, damage: 12 },
      shockLine: { ...ATTACK, length: 160 },
      fireField: { ...ATTACK, radius: 20, count: 2, maxAlive: 4 },
    },
    invulnerableMs: 1500,
  },
});

function validateBosses<T extends Record<string, BossDef>>(bosses: T): T {
  for (const [id, boss] of Object.entries(bosses)) {
    numbers(boss, { invulnerableMs: true }, `bosses.${id}`);
    if (boss.phases.length === 0) throw new Error(`Invalid balance: bosses.${id}.phases is empty`);
    boss.phases.forEach((phase, i) => {
      numbers(phase, { hpBelow: true, windupMul: true, speedMul: true }, `bosses.${id}.phases.${i}`);
      for (const attack of phase.attacks) {
        if (!boss.attacks[attack]) throw new Error(`Invalid balance: bosses.${id} has no numbers for ${attack}`);
      }
    });
    for (const [name, attack] of Object.entries(object(boss.attacks, `bosses.${id}.attacks`))) {
      numbers(attack, ATTACK, `bosses.${id}.attacks.${name}`);
    }
  }
  return bosses;
}
