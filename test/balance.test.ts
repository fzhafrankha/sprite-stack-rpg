import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { BOSSES, ENEMIES } from "../src/config/enemies";
import { ARMOR, chestCoinsAt, HEROES, POTION, PRICES, SKILLS, SWORDS } from "../src/config/shop";
import { LEVELS } from "../src/data/levels";
import { Battle } from "../src/game/battle";
import { parseLevel } from "../src/game/levelMap";
import { resolveHero } from "../src/game/loadout";
import { DEFAULT_SAVE } from "../src/save/save";
import type { HeroStats, SaveData, Tier, Vec } from "../src/types/shared";
import { gridOf } from "./helpers/grid";

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const MAPS = LEVELS.map(parseLevel);
/** 1-based numbers of the boss levels: the Goblin King, the Frost Giant and the castle. */
const KING = LEVELS.findIndex((l) => l.id === "forest-15") + 1;
const GIANT = LEVELS.findIndex((l) => l.id === "peaks-20") + 1;
const CASTLE = LEVELS.length;

/** Coins of a first clear: every wave's kill coins and every chest; optional arenas only when asked. */
function firstClear(levels: number, optional: boolean): number {
  return sum(
    MAPS.slice(0, levels).map((map, i) => {
      const kills = map.arenas
        .filter((a) => optional || !a.optional)
        .flatMap((a) => a.waves.flat().map((e) => e.count * ENEMIES[e.enemy].coins));
      return sum(kills) + map.chests.length * chestCoinsAt(i);
    }),
  );
}

/** Everything bought once; potions are consumed, so they are not part of it. */
const SHOP_TOTAL =
  sum(Object.values(SWORDS).map((s) => s.price + sum(s.upgrade))) +
  sum(ARMOR.price) +
  sum(Object.values(PRICES.heroes)) +
  Object.keys(SKILLS).length * sum(PRICES.skillUpgrade);

/** The knight with the gear a player can have bought on reaching this level (1-based). */
function gear(level: number): HeroStats {
  const patch: Partial<SaveData> =
    level <= 2
      ? {}
      : level <= 5
        ? { sword: "thorn", swords: { thorn: 0 } }
        : level <= 15
          ? { sword: "thorn", swords: { thorn: 1 }, armor: 1 }
          : { sword: "kingsbane", swords: { kingsbane: 1 }, armor: 2 };
  return resolveHero({ ...DEFAULT_SAVE, ...patch }, BALANCE);
}

/** Seconds to kill at half of the theoretical damage per second (sword and skill on cooldown). */
function killSeconds(hp: number, hero: HeroStats): number {
  const dps = (hero.attackDamage * 1000) / hero.attackCooldownMs + (hero.skillDamage * 1000) / hero.skillCooldownMs;
  return hp / (dps * 0.5);
}

const DT = 16;
const FLOOR = gridOf([
  "#".repeat(30),
  ...Array.from({ length: 17 }, (_, i) => (i === 8 ? "#..............P.............#" : "#............................#")),
  "#".repeat(30),
]);

/**
 * Survival model: the real battle rules on an open floor, level by level and wave by wave, with a bot
 * that walks to the nearest enemy, attacks without pause, casts when ready and never dodges or dashes.
 * The bot cannot die; the damage it takes is summed over the whole level, as HP carries between arenas.
 */
function botDamage(level: number): { damage: number; seconds: number; boss: number } {
  const hero = gear(level);
  const battle = new Battle(FLOOR, { ...hero, maxHp: 1_000_000 }, BALANCE, 0, level);
  const map = MAPS[level - 1]!;
  let damage = 0;
  let seconds = 0;
  let boss = 0;
  for (const wave of map.arenas.filter((a) => !a.optional).flatMap((a) => a.waves)) {
    const kinds = wave.flatMap((e) => Array.from({ length: e.count }, () => e.enemy));
    kinds.forEach((kind, i) => {
      const at: Vec = { x: FLOOR.start.x + Math.cos(i * 2.4) * (80 + (i % 3) * 15), y: FLOOR.start.y + Math.sin(i * 2.4) * (80 + (i % 3) * 15) };
      battle.spawn(kind, at);
    });
    const isBoss = kinds.some((k) => k in BOSSES);
    for (let t = 0; battle.enemies.length > 0; t += DT) {
      if (t > 600_000) throw new Error(`level ${level}: wave never ends`);
      const near = battle.enemies.reduce((a, b) => (Math.hypot(a.x - battle.hero.x, a.y - battle.hero.y) <= Math.hypot(b.x - battle.hero.x, b.y - battle.hero.y) ? a : b));
      const [dx, dy] = [near.x - battle.hero.x, near.y - battle.hero.y];
      const dist = Math.hypot(dx, dy);
      const move = dist > hero.attackRange - 4 ? { x: dx / dist, y: dy / dist } : { x: 0, y: 0 };
      const skill = dist <= hero.skillRadius;
      for (const e of battle.step(DT, { move, attack: true, skill, dash: false, potion: false })) {
        if (e.type !== "hurt") continue;
        damage += e.amount;
        if (isBoss) boss += e.amount;
      }
      seconds += DT / 1000;
      if (!battle.hitStopped) {
        for (const u of [battle.hero, ...battle.enemies]) {
          u.x = Math.min(29 * 16 - 5, Math.max(16 + 5, u.x + (u.vx * DT) / 1000));
          u.y = Math.min(18 * 16 - 5, Math.max(16 + 5, u.y + (u.vy * DT) / 1000));
        }
      }
    }
  }
  return { damage, seconds: Math.round(seconds), boss };
}

/** A reasonable player takes this share of what the bot takes. */
const DODGER = 0.4;
const pool = (level: number): number => HEROES.knight.maxHp + (level <= 2 ? POTION.start : POTION.maxCarry) * POTION.heal;

describe("economy", () => {
  it("pays for the thorn sword and the first armor by level 8", () => {
    expect(firstClear(8, false)).toBeGreaterThanOrEqual(SWORDS.thorn.price + ARMOR.price[0]);
  });

  it("pays 55-80% of the whole shop with every level cleared once", () => {
    expect(firstClear(LEVELS.length, false)).toBeGreaterThanOrEqual(0.55 * SHOP_TOTAL);
    expect(firstClear(LEVELS.length, true)).toBeLessThanOrEqual(0.8 * SHOP_TOTAL);
  });

  it("never asks for gear the player could not have paid for", () => {
    const cost = (level: number): number => {
      const { swordModel } = gear(level);
      const thorn = swordModel === SWORDS.thorn.model ? SWORDS.thorn.price + (level > 5 ? SWORDS.thorn.upgrade[0] : 0) : 0;
      const armor = sum(ARMOR.price.slice(0, (level <= 5 ? 0 : level <= 15 ? 1 : 2) as Tier));
      const kings = level === 16 ? SWORDS.thorn.price + SWORDS.thorn.upgrade[0] + SWORDS.kingsbane.price + SWORDS.kingsbane.upgrade[0] : 0;
      return thorn + armor + kings;
    };
    for (let level = 2; level <= LEVELS.length; level++) expect(firstClear(level - 1, false), `level ${level}`).toBeGreaterThanOrEqual(cost(level));
  });
});

describe("boss fights", () => {
  it("lasts 45-90 s against the Goblin King with thorn 1 and armor 1", () => {
    const seconds = killSeconds(ENEMIES.goblinKing.maxHp, gear(15));
    expect(seconds).toBeGreaterThanOrEqual(45);
    expect(seconds).toBeLessThanOrEqual(90);
  });

  it("lasts 60-120 s against the Monster Lord with kingsbane 1 and armor 2", () => {
    const seconds = killSeconds(ENEMIES.monsterLord.maxHp, gear(CASTLE));
    expect(seconds).toBeGreaterThanOrEqual(60);
    expect(seconds).toBeLessThanOrEqual(120);
  });
});

describe("survival", () => {
  const results = LEVELS.map((_, i) => botDamage(i + 1));

  it.each(LEVELS.map((l, i) => [l.id, i + 1] as const))("%s can be won by a player who dodges reasonably", (_id, level) => {
    expect(results[level - 1]!.damage * DODGER).toBeLessThanOrEqual(pool(level));
  });

  it("still kills a player who never dodges a boss", () => {
    for (const level of [KING, GIANT, CASTLE]) expect(results[level - 1]!.boss, `level ${level}`).toBeGreaterThan(HEROES.knight.maxHp);
  });
});
