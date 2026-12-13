import type { AttackDef, AttackId, BossDef } from "../game/enemies/types";
import type { ModelName } from "../stack/models";
import type { BossId, EnemyDef, EnemyId } from "../types/shared";
import { numbers, object, oneOf, validateEnemies } from "./validate";

const BASE = { keepAwayPx: 0, projectileSpeed: 0, aoeRadius: 0, lungeSpeed: 0, puddleMs: 0 };

/** What each throws, where it is not a stone. */
export const SHOT_MODELS: Partial<Record<EnemyId, ModelName>> = { iceShaman: "iceShard", frostGiant: "snowball", dustMage: "sandBolt", sandTyrant: "sandBolt", boneArcher: "boneArrow", boneLich: "orb" };

export const ENEMIES: Record<EnemyId, EnemyDef> = validateEnemies({
  grunt: {
    ...BASE,
    maxHp: 40,
    speed: 45,
    damage: 10,
    attackRange: 18,
    windupMs: 500,
    cooldownMs: 1200,
    coins: 6,
    behavior: "melee",
    model: "goblin",
    bodyPx: 10,
    knockbackMul: 1,
  },
  slinger: {
    ...BASE,
    maxHp: 28,
    speed: 40,
    damage: 7,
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
    damage: 20,
    attackRange: 24,
    windupMs: 900,
    cooldownMs: 1800,
    coins: 16,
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
    maxHp: 3600,
    speed: 38,
    damage: 20,
    attackRange: 24,
    windupMs: 800,
    cooldownMs: 1400,
    coins: 160,
    behavior: "boss",
    model: "goblinKing",
    bodyPx: 18,
    knockbackMul: 0,
  },
  // Frozen Peaks.
  frostImp: {
    ...BASE,
    maxHp: 56,
    speed: 48,
    damage: 13,
    attackRange: 18,
    windupMs: 500,
    cooldownMs: 1200,
    coins: 4,
    behavior: "melee",
    model: "frostImp",
    bodyPx: 10,
    knockbackMul: 1,
  },
  iceShaman: {
    ...BASE,
    maxHp: 38,
    speed: 40,
    damage: 9,
    attackRange: 110,
    windupMs: 650,
    cooldownMs: 1800,
    coins: 6,
    behavior: "ranged",
    model: "iceShaman",
    inflicts: "slow",
    bodyPx: 10,
    knockbackMul: 1,
    keepAwayPx: 70,
    projectileSpeed: 120,
  },
  yeti: {
    ...BASE,
    maxHp: 170,
    speed: 30,
    damage: 24,
    attackRange: 24,
    windupMs: 900,
    cooldownMs: 1800,
    coins: 10,
    behavior: "slam",
    model: "yeti",
    bodyPx: 16,
    knockbackMul: 0.25,
    aoeRadius: 30,
  },
  snowWolf: {
    ...BASE,
    maxHp: 30,
    speed: 88,
    damage: 10,
    attackRange: 16,
    windupMs: 350,
    cooldownMs: 900,
    coins: 4,
    behavior: "lunge",
    model: "snowWolf",
    bodyPx: 10,
    knockbackMul: 1,
    lungeSpeed: 200,
  },
  frostGiant: {
    ...BASE,
    maxHp: 4200,
    speed: 38,
    damage: 20,
    attackRange: 24,
    windupMs: 800,
    cooldownMs: 1400,
    coins: 160,
    behavior: "boss",
    model: "frostGiant",
    bodyPx: 18,
    knockbackMul: 0,
  },
  // Scorched Desert. Its levels send the biggest crowds, so each monster hits and pays less than a peak one.
  sandRaider: {
    ...BASE,
    maxHp: 60,
    speed: 50,
    damage: 10,
    attackRange: 18,
    windupMs: 500,
    cooldownMs: 1200,
    coins: 3,
    behavior: "melee",
    model: "sandRaider",
    bodyPx: 10,
    knockbackMul: 1,
  },
  scorpion: {
    ...BASE,
    maxHp: 32,
    speed: 88,
    damage: 7,
    attackRange: 16,
    windupMs: 350,
    cooldownMs: 900,
    coins: 3,
    behavior: "lunge",
    model: "scorpion",
    bodyPx: 10,
    knockbackMul: 1,
    inflicts: "poison",
    lungeSpeed: 200,
  },
  dustMage: {
    ...BASE,
    maxHp: 40,
    speed: 40,
    damage: 5,
    attackRange: 110,
    windupMs: 650,
    cooldownMs: 1800,
    coins: 4,
    behavior: "ranged",
    model: "dustMage",
    bodyPx: 10,
    knockbackMul: 1,
    inflicts: "slow",
    keepAwayPx: 70,
    projectileSpeed: 120,
  },
  mummy: {
    ...BASE,
    maxHp: 180,
    speed: 28,
    damage: 16,
    attackRange: 24,
    windupMs: 900,
    cooldownMs: 1800,
    coins: 8,
    behavior: "slam",
    model: "mummy",
    bodyPx: 16,
    knockbackMul: 0.25,
    aoeRadius: 32,
  },
  sandTyrant: {
    ...BASE,
    maxHp: 4500,
    speed: 40,
    damage: 20,
    attackRange: 24,
    windupMs: 800,
    cooldownMs: 1400,
    coins: 160,
    behavior: "boss",
    model: "sandTyrant",
    bodyPx: 18,
    knockbackMul: 0,
  },
  // Sunken Crypt. It comes last but one, when most of the shop is paid for, so its monsters pay little: a first
  // clear of the whole game stays within 90% of the shop (balance.test).
  skeleton: {
    ...BASE,
    maxHp: 70,
    speed: 46,
    damage: 10,
    attackRange: 18,
    windupMs: 500,
    cooldownMs: 1200,
    coins: 2,
    behavior: "melee",
    model: "skeleton",
    bodyPx: 10,
    knockbackMul: 1,
  },
  ghoul: {
    ...BASE,
    maxHp: 40,
    speed: 90,
    damage: 7,
    attackRange: 16,
    windupMs: 350,
    cooldownMs: 900,
    coins: 1,
    behavior: "lunge",
    model: "ghoul",
    bodyPx: 10,
    knockbackMul: 1,
    lungeSpeed: 200,
  },
  boneArcher: {
    ...BASE,
    maxHp: 46,
    speed: 40,
    damage: 5,
    attackRange: 110,
    windupMs: 650,
    cooldownMs: 1700,
    coins: 2,
    behavior: "ranged",
    model: "boneArcher",
    bodyPx: 10,
    knockbackMul: 1,
    keepAwayPx: 70,
    projectileSpeed: 150,
  },
  bloatedCorpse: {
    ...BASE,
    maxHp: 210,
    speed: 26,
    damage: 16,
    attackRange: 24,
    windupMs: 900,
    cooldownMs: 1900,
    coins: 5,
    behavior: "slam",
    model: "bloatedCorpse",
    bodyPx: 16,
    knockbackMul: 0.25,
    aoeRadius: 32,
    puddleMs: 4000,
  },
  boneLich: {
    ...BASE,
    maxHp: 4800,
    speed: 38,
    damage: 20,
    attackRange: 24,
    windupMs: 800,
    cooldownMs: 1400,
    coins: 160,
    behavior: "boss",
    model: "boneLich",
    bodyPx: 18,
    knockbackMul: 0,
  },
  monsterLord: {
    ...BASE,
    maxHp: 5400,
    speed: 44,
    damage: 24,
    attackRange: 24,
    windupMs: 800,
    cooldownMs: 1400,
    coins: 300,
    behavior: "boss",
    model: "monsterLord",
    bodyPx: 18,
    knockbackMul: 0,
  },
});

/** Tuning that is not part of one enemy's definition: projectile and hazard limits, brain timings. */
export const COMBAT = {
  /** Radius of a shot; it hits the hero when its centre is this close plus half the hero's body. */
  projectileRadiusPx: 3,
  /** A shot starts this far from the shooter along its angle. */
  muzzlePx: 8,
  /** Limits that keep a crowded fight cheap on a phone; threats past them are dropped. */
  maxProjectiles: 24,
  maxHazards: 8,
  /** Poison puddles on the ground at once; the oldest goes first. */
  maxPuddles: 6,
  /** Runner: how long the lunge lasts. The windup starts when the hero is within reach plus that distance. */
  lungeMs: 160,
  /** Slinger: longest it backs away before it fires anyway, so a wall behind it cannot lock it. */
  retreatMaxMs: 1500,
  /** Boss attacks that are not melee start from this distance. */
  bossRangePx: 150,
  /** Summoned goblins appear this far from the boss. */
  summonRingPx: 24,
  /** Orbs of a ring appear this far from the boss, so a hero hugging him has time to react. */
  ringStartPx: 26,
  /** Distance between the points tested when asking whether two spots see each other. */
  losStepPx: 4,
  /** Fire circles land within this distance of the hero. */
  fireSpreadPx: 36,
  /** Angle between neighbouring rocks of a volley. */
  volleySpreadRad: 0.35,
  /** No boss windup may be shorter than this, whatever the phase multiplier. */
  bossMinWindupMs: 600,
};
numbers(COMBAT, COMBAT, "combat");

const ATTACK: AttackDef = { windupMs: 800, cooldownMs: 1200, damage: 0, radius: 0, length: 0, count: 0, speed: 0, maxAlive: 0 };

/** Fields an attack cannot do without, besides its windup and cooldown. */
const NEEDS: Record<AttackId, (keyof AttackDef)[]> = {
  slam: ["damage", "radius"],
  cleave: ["damage", "radius"],
  charge: ["damage", "radius", "length", "speed"],
  shockLine: ["damage", "radius", "length"],
  fireField: ["damage", "radius", "count", "maxAlive"],
  volley: ["damage", "count", "speed"],
  orbRing: ["damage", "count", "speed"],
  summon: ["count", "maxAlive"],
};

/**
 * Boss patterns: the phase in force is the last whose hpBelow the boss has reached. For a line,
 * radius is half its width. Every damaging attack is a warned hazard, or a shot that follows a windup.
 * A charge shows its strip for the whole windup but deals its damage during the dash, once, when the
 * boss reaches the hero; a shockLine deals its damage when its windup ends. Circles and lines only
 * hurt a hero they have a clear line to. A summon names who it calls.
 */
export const BOSSES: Record<BossId, BossDef> = validateBosses({
  goblinKing: {
    name: "Goblin King",
    phases: [
      { hpBelow: 1, windupMul: 1, speedMul: 1, attacks: ["slam", "charge"] },
      { hpBelow: 0.66, windupMul: 1, speedMul: 1, attacks: ["slam", "charge", "summon", "volley"] },
      { hpBelow: 0.33, windupMul: 0.8, speedMul: 1.15, attacks: ["slam", "charge", "summon", "volley"] },
    ],
    attacks: {
      slam: { ...ATTACK, cooldownMs: 2000, damage: 18, radius: 36 },
      charge: { ...ATTACK, windupMs: 850, cooldownMs: 2000, damage: 16, radius: 12, length: 120, speed: 220 },
      summon: { ...ATTACK, windupMs: 900, cooldownMs: 2000, count: 2, maxAlive: 4, kind: "grunt" },
      volley: { ...ATTACK, cooldownMs: 2000, damage: 8, count: 3, speed: 120 },
    },
    invulnerableMs: 1500,
  },
  // Ice spike lines (shockLine), avalanche circles (fireField), snowball throws (volley).
  frostGiant: {
    name: "Frost Giant",
    phases: [
      { hpBelow: 1, windupMul: 1, speedMul: 1, attacks: ["slam", "volley"] },
      { hpBelow: 0.66, windupMul: 1, speedMul: 1, attacks: ["slam", "volley", "shockLine"] },
      { hpBelow: 0.33, windupMul: 0.8, speedMul: 1.1, attacks: ["slam", "volley", "shockLine", "fireField"] },
    ],
    attacks: {
      slam: { ...ATTACK, cooldownMs: 2000, damage: 18, radius: 36 },
      volley: { ...ATTACK, cooldownMs: 2000, damage: 9, count: 3, speed: 120 },
      shockLine: { ...ATTACK, windupMs: 850, cooldownMs: 1900, damage: 20, radius: 8, length: 160 },
      fireField: { ...ATTACK, windupMs: 900, cooldownMs: 2100, damage: 16, radius: 20, count: 3, maxAlive: 4 },
    },
    invulnerableMs: 1500,
  },
  // He rushes and stamps; later the sand opens in pits (fireField), scorpions crawl out and he bursts into a ring of sand.
  sandTyrant: {
    name: "Sand Tyrant",
    phases: [
      { hpBelow: 1, windupMul: 1, speedMul: 1, attacks: ["charge", "slam"] },
      { hpBelow: 0.66, windupMul: 1, speedMul: 1, attacks: ["charge", "slam", "fireField", "summon"] },
      { hpBelow: 0.33, windupMul: 0.8, speedMul: 1.15, attacks: ["charge", "slam", "fireField", "summon", "orbRing"] },
    ],
    attacks: {
      charge: { ...ATTACK, windupMs: 850, cooldownMs: 1800, damage: 18, radius: 12, length: 140, speed: 240 },
      slam: { ...ATTACK, cooldownMs: 2000, damage: 18, radius: 40 },
      fireField: { ...ATTACK, windupMs: 900, cooldownMs: 2000, damage: 15, radius: 22, count: 4, maxAlive: 4 },
      summon: { ...ATTACK, windupMs: 900, cooldownMs: 2000, count: 2, maxAlive: 3, kind: "scorpion" },
      orbRing: { ...ATTACK, windupMs: 900, cooldownMs: 2000, damage: 9, count: 8, speed: 90 },
    },
    invulnerableMs: 1500,
  },
  // Bone volleys and a slam; later bone lines and risen skeletons, then rings of skulls and grave circles.
  boneLich: {
    name: "Bone Lich",
    phases: [
      { hpBelow: 1, windupMul: 1, speedMul: 1, attacks: ["volley", "slam"] },
      { hpBelow: 0.66, windupMul: 1, speedMul: 1, attacks: ["volley", "slam", "shockLine", "summon"] },
      { hpBelow: 0.33, windupMul: 0.8, speedMul: 1.1, attacks: ["volley", "slam", "shockLine", "summon", "orbRing", "fireField"] },
    ],
    attacks: {
      volley: { ...ATTACK, cooldownMs: 1900, damage: 10, count: 3, speed: 130 },
      slam: { ...ATTACK, cooldownMs: 2000, damage: 20, radius: 36 },
      shockLine: { ...ATTACK, windupMs: 850, cooldownMs: 1900, damage: 21, radius: 8, length: 160 },
      summon: { ...ATTACK, windupMs: 900, cooldownMs: 2000, count: 2, maxAlive: 3, kind: "skeleton" },
      orbRing: { ...ATTACK, windupMs: 900, cooldownMs: 2000, damage: 9, count: 8, speed: 90 },
      fireField: { ...ATTACK, windupMs: 900, cooldownMs: 2100, damage: 15, radius: 20, count: 3, maxAlive: 4 },
    },
    invulnerableMs: 1500,
  },
  monsterLord: {
    name: "Monster Lord",
    phases: [
      { hpBelow: 1, windupMul: 1, speedMul: 1, attacks: ["cleave", "orbRing"] },
      { hpBelow: 0.66, windupMul: 0.9, speedMul: 1.1, attacks: ["cleave", "orbRing", "shockLine"] },
      { hpBelow: 0.33, windupMul: 0.8, speedMul: 1.2, attacks: ["cleave", "orbRing", "shockLine", "fireField"] },
    ],
    attacks: {
      cleave: { ...ATTACK, cooldownMs: 1700, damage: 20, radius: 30 },
      orbRing: { ...ATTACK, windupMs: 900, cooldownMs: 2000, damage: 10, count: 8, speed: 90 },
      shockLine: { ...ATTACK, windupMs: 850, cooldownMs: 1900, damage: 22, radius: 8, length: 160 },
      fireField: { ...ATTACK, windupMs: 900, cooldownMs: 2100, damage: 18, radius: 20, count: 3, maxAlive: 4 },
    },
    invulnerableMs: 1500,
  },
});

export function validateBosses<T extends Record<string, BossDef>>(bosses: T): T {
  for (const [id, boss] of Object.entries(bosses)) {
    const fail = (what: string): never => {
      throw new Error(`Invalid balance: bosses.${id} ${what}`);
    };
    numbers(boss, { invulnerableMs: true }, `bosses.${id}`);
    if (boss.phases.length === 0) fail("has no phases");
    boss.phases.forEach((phase, i) => {
      numbers(phase, { hpBelow: true, windupMul: true, speedMul: true }, `bosses.${id}.phases.${i}`);
      if (i === 0 && phase.hpBelow !== 1) fail("must start its first phase at hpBelow 1");
      if (i > 0 && phase.hpBelow >= boss.phases[i - 1]!.hpBelow) fail(`phase ${i} must start lower than the one before`);
      if (phase.attacks.every((a) => a === "summon")) fail(`phase ${i} needs an attack other than summon`);
      for (const name of phase.attacks) {
        const attack = boss.attacks[name];
        if (!attack) fail(`has no numbers for ${name}`);
        // A boss attack must always be dodgeable: its warning lasts at least bossMinWindupMs.
        else if (attack.windupMs * phase.windupMul < COMBAT.bossMinWindupMs) fail(`${name} warns too briefly in phase ${i}`);
      }
    });
    for (const [name, attack] of Object.entries(object(boss.attacks, `bosses.${id}.attacks`))) {
      numbers(attack, ATTACK, `bosses.${id}.attacks.${name}`);
      for (const field of NEEDS[name as AttackId] ?? fail(`has an unknown attack ${name}`)) {
        if (!(attack as AttackDef)[field]) fail(`${name}.${field} must be above 0`);
      }
      if (name === "summon") oneOf((attack as AttackDef).kind, ENEMIES, `bosses.${id}.attacks.summon.kind`);
      const { count, maxAlive } = attack as AttackDef;
      if (maxAlive && count > maxAlive) fail(`${name}.count is above maxAlive`);
    }
  }
  return bosses;
}
