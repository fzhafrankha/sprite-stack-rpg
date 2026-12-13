import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { BOSSES, ENEMIES } from "../src/config/enemies";
import { ACCESSORIES, ARMOR, ARMORS, chestCoinsAt, HEROES, ITEMS, POTION, PRICES, SKILLS, SWORDS } from "../src/config/shop";
import { biomeOf, LEVELS } from "../src/data/levels";
import { Battle } from "../src/game/battle";
import { parseLevel } from "../src/game/levelMap";
import { resolveHero } from "../src/game/loadout";
import { DEFAULT_SAVE } from "../src/save/save";
import type { HeroStats, SaveData, Tier, Vec } from "../src/types/shared";
import { gridOf } from "./helpers/grid";

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const MAPS = LEVELS.map(parseLevel);
/** 1-based numbers of the boss levels: the Goblin King, the Frost Giant, the Sand Tyrant, the Bone Lich and the castle. */
const KING = LEVELS.findIndex((l) => l.id === "forest-15") + 1;
const GIANT = LEVELS.findIndex((l) => l.id === "peaks-20") + 1;
const TYRANT = LEVELS.findIndex((l) => l.id === "desert-20") + 1;
const LICH = LEVELS.findIndex((l) => l.id === "crypt-20") + 1;
const CASTLE = LEVELS.length;

/** Coins of a first clear: every wave's kill coins and every chest; optional arenas only when asked. */
function firstClear(levels: number, optional: boolean): number {
  return sum(
    MAPS.slice(0, levels).map((map, i) => {
      const kills = map.arenas
        .filter((a) => optional || !a.optional)
        .flatMap((a) => a.waves.flat().map((e) => e.count * ENEMIES[e.enemy].coins));
      return sum(kills) + map.chests.length * chestCoinsAt(i, map.def.biome);
    }),
  );
}

/** Everything bought once; potions and items are consumed, so they are not part of it. */
const SHOP_TOTAL =
  sum(Object.values(SWORDS).map((s) => s.price + sum(s.upgrade))) +
  sum(ARMOR.price) +
  sum(Object.values(ARMORS).map((a) => a.price)) +
  sum(Object.values(ACCESSORIES).map((a) => a.price)) +
  sum(Object.values(PRICES.heroes)) +
  Object.keys(SKILLS).length * sum(PRICES.skillUpgrade);

/**
 * A buyer who puts damage first, as far as a first clear pays on reaching a level (1-based): kingsbane and
 * its upgrades, then the skill, then armor. Thorn is bought on the way. null: that sword is not bought yet.
 */
const GEAR: readonly { from: number; thorn: Tier | null; kings: Tier | null; skill: Tier; armor: Tier }[] = [
  { from: 1, thorn: null, kings: null, skill: 0, armor: 0 },
  { from: 3, thorn: 0, kings: null, skill: 0, armor: 1 },
  { from: 5, thorn: 2, kings: null, skill: 1, armor: 1 },
  { from: 9, thorn: 2, kings: 1, skill: 1, armor: 1 },
  { from: 11, thorn: 2, kings: 2, skill: 1, armor: 1 },
  { from: 13, thorn: 2, kings: 3, skill: 2, armor: 1 },
  { from: KING, thorn: 2, kings: 3, skill: 3, armor: 1 },
  { from: KING + 1, thorn: 2, kings: 3, skill: 3, armor: 2 },
  { from: KING + 6, thorn: 2, kings: 3, skill: 3, armor: 3 },
];
const tierAt = (level: number): (typeof GEAR)[number] => [...GEAR].reverse().find((g) => g.from <= level)!;

/** The knight with the gear a player can have bought on reaching this level. */
function gear(level: number): HeroStats {
  const { thorn, kings, skill, armor } = tierAt(level);
  const patch: Partial<SaveData> = {
    armor,
    skills: { ...DEFAULT_SAVE.skills, knight: skill },
    ...(kings !== null ? { sword: "kingsbane", swords: { kingsbane: kings } } : thorn !== null ? { sword: "thorn", swords: { thorn } } : {}),
  };
  return resolveHero({ ...DEFAULT_SAVE, ...patch }, BALANCE);
}

/** Coins spent to own that gear, counting the thorn sword a kingsbane owner bought on the way. */
function gearCost(level: number): number {
  const { thorn, kings, skill, armor } = tierAt(level);
  const sword = (id: "thorn" | "kingsbane", tier: Tier | null): number => (tier === null ? 0 : SWORDS[id].price + sum(SWORDS[id].upgrade.slice(0, tier)));
  return sword("thorn", thorn) + sword("kingsbane", kings) + sum(PRICES.skillUpgrade.slice(0, skill)) + sum(ARMOR.price.slice(0, armor));
}

/** Seconds to kill at half of the theoretical damage per second (sword and skill on cooldown). */
function killSeconds(hp: number, hero: HeroStats): number {
  const dps = (Math.round(hero.attackDamage * hero.bossMul) * 1000) / hero.attackCooldownMs + (hero.skillDamage * 1000) / hero.skillCooldownMs;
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
function botDamage(level: number, heatless = false): { damage: number; status: number; seconds: number; boss: number } {
  const hero = gear(level);
  const map = MAPS[level - 1]!;
  // The biome's ambient status is on for the whole fight: the bot never looks for a campfire mid-arena.
  const { ambient, relief } = biomeOf(map.def.biome);
  const env = { ambient: heatless ? null : ambient, relief, storm: false, zones: [] };
  const battle = new Battle(FLOOR, { ...hero, maxHp: 1_000_000 }, BALANCE, 0, level, env);
  let damage = 0;
  /** Damage over time, which no dodge avoids. */
  let status = 0;
  let seconds = 0;
  let boss = 0;
  for (const wave of map.arenas.filter((a) => !a.optional).flatMap((a) => [null, ...a.waves])) {
    // A campfire stands before every arena, so each one starts warm.
    if (!wave) {
      battle.status.clear();
      continue;
    }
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
        if (e.type === "tick") status += e.amount;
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
  return { damage, status, seconds: Math.round(seconds), boss };
}

/** A reasonable player takes this share of what the bot takes. */
const DODGER = 0.4;
const pool = (level: number): number => HEROES.knight.maxHp + (level <= 2 ? POTION.start : POTION.maxCarry) * POTION.heal;

describe("economy", () => {
  it("pays for the thorn sword and the first armor by level 8", () => {
    expect(firstClear(8, false)).toBeGreaterThanOrEqual(SWORDS.thorn.price + ARMOR.price[0]);
  });

  it("pays desert monsters in the same range as the other biomes", () => {
    for (const id of ["sandRaider", "scorpion", "dustMage", "mummy"] as const) expect(ENEMIES[id].coins, id).toBeGreaterThanOrEqual(3);
    expect(ENEMIES.sandTyrant.coins).toBe(ENEMIES.frostGiant.coins);
  });

  it("pays something for every monster, and the Bone Lich like the Sand Tyrant", () => {
    for (const [id, { coins }] of Object.entries(ENEMIES)) expect(coins, id).toBeGreaterThan(0);
    expect(ENEMIES.boneLich.coins).toBe(ENEMIES.sandTyrant.coins);
  });

  it("pays 55-90% of the whole shop with every level cleared once", () => {
    expect(firstClear(LEVELS.length, false)).toBeGreaterThanOrEqual(0.55 * SHOP_TOTAL);
    expect(firstClear(LEVELS.length, true)).toBeLessThanOrEqual(0.9 * SHOP_TOTAL);
  });

  it.each(Object.entries({ ...SWORDS, ...ARMORS, ...ACCESSORIES, ...ITEMS }).filter(([, d]) => d.price > 0))(
    "can pay for the %s by the time it is sold",
    (_id, { price, unlockLevel }) => {
      expect(firstClear(Math.max(1, unlockLevel), false)).toBeGreaterThanOrEqual(price);
    },
  );

  it("never asks for gear the player could not have paid for", () => {
    for (let level = 2; level <= LEVELS.length; level++) expect(firstClear(level - 1, false), `level ${level}`).toBeGreaterThanOrEqual(gearCost(level));
  });
});

describe("statuses in the survival model", () => {
  const status = (id: string): number => botDamage(LEVELS.findIndex((l) => l.id === id) + 1).status;

  it("is under the cold in the peaks and the heat in the desert, and nowhere else", () => {
    expect(status("peaks-20")).toBeGreaterThan(0);
    // Scorpions poison as well, so the desert is measured against itself without its ambient.
    const desert = LEVELS.findIndex((l) => l.id === "desert-20") + 1;
    expect(status("desert-20")).toBeGreaterThan(botDamage(desert, true).status);
    expect(status("forest-15")).toBe(0);
  });
});

describe("boss fights", () => {
  it("lasts 45-90 s against the Goblin King with the most damage a player can own by then", () => {
    const seconds = killSeconds(ENEMIES.goblinKing.maxHp, gear(15));
    expect(seconds).toBeGreaterThanOrEqual(45);
    expect(seconds).toBeLessThanOrEqual(90);
  });

  it("lasts 50-100 s against the Frost Giant with the gear of the last peak", () => {
    const seconds = killSeconds(ENEMIES.frostGiant.maxHp, gear(GIANT));
    expect(seconds).toBeGreaterThanOrEqual(50);
    expect(seconds).toBeLessThanOrEqual(100);
  });

  it("lasts 50-100 s against the Sand Tyrant with the gear of the last desert level", () => {
    const seconds = killSeconds(ENEMIES.sandTyrant.maxHp, gear(TYRANT));
    expect(seconds).toBeGreaterThanOrEqual(50);
    expect(seconds).toBeLessThanOrEqual(100);
  });

  it("lasts 50-100 s against the Bone Lich with the gear of the last crypt level", () => {
    const seconds = killSeconds(ENEMIES.boneLich.maxHp, gear(LICH));
    expect(seconds).toBeGreaterThanOrEqual(50);
    expect(seconds).toBeLessThanOrEqual(100);
  });

  it("lasts 60-120 s against the Monster Lord with the gear of the castle", () => {
    const seconds = killSeconds(ENEMIES.monsterLord.maxHp, gear(CASTLE));
    expect(seconds).toBeGreaterThanOrEqual(60);
    expect(seconds).toBeLessThanOrEqual(120);
  });
});

describe("survival", () => {
  const results = LEVELS.map((_, i) => botDamage(i + 1));

  it.each(LEVELS.map((l, i) => [l.id, i + 1] as const))("%s can be won by a player who dodges reasonably", (_id, level) => {
    const { damage, status } = results[level - 1]!;
    expect(damage * DODGER + status).toBeLessThanOrEqual(pool(level));
  });

  it("leaves a tenth of the pool to spare in the desert, for the quicksand and gusts the model leaves out", () => {
    LEVELS.forEach((l, i) => {
      if (!l.id.startsWith("desert")) return;
      const { damage, status } = results[i]!;
      expect(damage * DODGER + status, l.id).toBeLessThanOrEqual(0.9 * pool(i + 1));
    });
  });

  it("leaves a tenth of the pool to spare in the crypt, puddles included, for the hands the model leaves out", () => {
    LEVELS.forEach((l, i) => {
      if (!l.id.startsWith("crypt")) return;
      const { damage, status } = results[i]!;
      expect(damage * DODGER + status, l.id).toBeLessThanOrEqual(0.9 * pool(i + 1));
    });
  });

  it("still kills a player who never dodges a boss", () => {
    for (const level of [KING, GIANT, TYRANT, LICH, CASTLE]) expect(results[level - 1]!.boss, `level ${level}`).toBeGreaterThan(HEROES.knight.maxHp);
  });
});
