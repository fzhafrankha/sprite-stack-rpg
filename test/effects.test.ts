import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { HIT } from "../src/config/hit";
import { ITEMS, SKILLS, SWORDS } from "../src/config/shop";
import { ENEMY_STATUS, STATUS } from "../src/config/status";
import { Battle, type BattleEvent, type Intent } from "../src/game/battle";
import { inflict, noAilments, tickAilments } from "../src/game/effects";
import { resolveHero } from "../src/game/loadout";
import { HeroStatus } from "../src/game/status";
import { DEFAULT_SAVE } from "../src/save/save";
import type { ItemId, SaveData } from "../src/types/shared";
import { gridOf, PILLARS } from "./helpers/grid";

const level = gridOf(PILLARS);
const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const act = (over: Partial<Intent>): Intent => ({ ...idle, ...over });
const hero = (patch: Partial<SaveData> = {}): ReturnType<typeof resolveHero> => resolveHero({ ...DEFAULT_SAVE, ...patch }, BALANCE);
const COLD = { ambient: "cold", relief: [], storm: false, zones: [] } as const;

function start(patch: Partial<SaveData> = {}, item: ItemId | null = null, count = 2, cold = false): Battle {
  return new Battle(level, hero(patch), BALANCE, 0, 1, cold ? COLD : undefined, item && { id: item, count });
}

/** One enemy `dx` pixels right of the hero, its spawn event already handed out. */
function foe(battle: Battle, kind: "grunt" | "brute" | "goblinKing" = "brute", dx = 20): Battle["enemies"][number] {
  const enemy = battle.spawn(kind, { x: battle.hero.x + dx, y: battle.hero.y });
  battle.step(16, idle);
  return enemy;
}

function run(battle: Battle, ms: number, intent = idle): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let t = 0; t < ms; t += 20) events.push(...battle.step(20, intent));
  return events;
}

/** Keeps the enemy out of reach, so only what is already on it can act. */
function away(battle: Battle): void {
  for (const e of battle.enemies) Object.assign(e, { x: battle.hero.x + 300, y: battle.hero.y });
}

const ticks = (events: BattleEvent[]): number =>
  events.reduce((sum, e) => sum + (e.type === "ailment" ? e.amount : 0), 0);

describe("enemy ailments", () => {
  it("ticks ENEMY_STATUS damage for the time given", () => {
    const on = noAilments();
    inflict(on, { status: "burn", ms: 2000 });
    let damage = 0;
    for (let t = 0; t < 4000; t += 20) damage += tickAilments(on, 20);
    expect(damage).toBe((2000 / ENEMY_STATUS.burn.tickMs) * ENEMY_STATUS.burn.damage);
  });

  it("keeps its rhythm when refreshed faster than it ticks", () => {
    const on = noAilments();
    let damage = 0;
    for (let t = 0; t < 2100; t += 20) {
      if (t % 400 === 0) inflict(on, { status: "poison", ms: 3000 });
      damage += tickAilments(on, 20);
    }
    expect(damage).toBe(3 * ENEMY_STATUS.poison.damage);
  });
});

describe("sword effects", () => {
  const swing = (b: Battle): BattleEvent[] => {
    const events = b.step(16, act({ attack: true }));
    events.push(...run(b, 2 * BALANCE.heroes.knight.attackCooldownMs));
    return events;
  };
  const blows = (events: BattleEvent[]): { amount: number; sword?: "hit" | "double" }[] =>
    events.flatMap((e) => (e.type === "hit" ? [{ amount: e.amount, sword: e.sword }] : []));
  const beside = (b: Battle, enemy: Battle["enemies"][number]): void => void Object.assign(enemy, { x: b.hero.x + 20, y: b.hero.y, hp: 1000 });

  it("iron pushes a hit enemy farther than other swords, and the skill does not", () => {
    const shove = (patch: Partial<SaveData>, intent: Partial<Intent>): number => {
      const b = start(patch);
      const enemy = foe(b, "grunt");
      enemy.hp = 1000;
      b.step(16, act(intent));
      run(b, HIT.stopMs);
      b.step(16, idle);
      return Math.hypot(enemy.vx, enemy.vy);
    };
    const plain = shove({ sword: "kingsbane", swords: { kingsbane: 0 } }, { attack: true });
    expect(shove({}, { attack: true })).toBeCloseTo(plain * SWORDS.iron.knockbackMul!);
    expect(shove({}, { skill: true })).toBeCloseTo(plain);
  });

  it("thorn strikes twice on every third hit", () => {
    const b = start({ sword: "thorn", swords: { thorn: 0 } });
    const enemy = foe(b);
    const counts = [1, 2, 3, 4, 5, 6].map(() => {
      beside(b, enemy);
      return blows(swing(b)).map((h) => h.sword);
    });
    expect(counts).toEqual([["hit"], ["hit"], ["hit", "double"], ["hit"], ["hit"], ["hit", "double"]]);
  });

  it("kingsbane hurts a boss more, and only a boss", () => {
    const dealt = (kind: "brute" | "goblinKing"): number => {
      const b = start({ sword: "kingsbane", swords: { kingsbane: 0 } });
      foe(b, kind);
      return blows(b.step(16, act({ attack: true })))[0]!.amount;
    };
    expect(dealt("brute")).toBe(SWORDS.kingsbane.damage[0]);
    expect(dealt("goblinKing")).toBe(Math.round(SWORDS.kingsbane.damage[0] * SWORDS.kingsbane.bossMul!));
  });

  it("marks only sword blows as the sword's", () => {
    const b = start();
    foe(b);
    expect(blows(b.step(16, act({ skill: true })))[0]!.sword).toBeUndefined();
  });

  it.each(["venom", "ember"] as const)("%s keeps hurting after the hit, without hit stop or knockback", (sword) => {
    const b = start({ sword, swords: { [sword]: 0 } });
    const enemy = foe(b, "grunt");
    b.step(16, act({ attack: true }));
    const after = enemy.hp;
    expect(after).toBe(BALANCE.enemies.grunt.maxHp - SWORDS[sword].damage[0]);
    run(b, HIT.stopMs + HIT.knockbackMs);
    away(b);
    let stopped = false;
    const events: BattleEvent[] = [];
    for (let t = 0; t < 4000; t += 20) {
      events.push(...b.step(20, idle));
      stopped ||= b.hitStopped;
    }
    expect(ticks(events)).toBeGreaterThan(0);
    expect(enemy.hp).toBe(after - ticks(events));
    expect(stopped).toBe(false);
  });

  it("frost slows for its time and a plain sword leaves nothing", () => {
    const frost = start({ sword: "frost", swords: { frost: 0 } });
    const chilled = foe(frost);
    frost.step(16, act({ attack: true }));
    expect(chilled.slowMul).toBe(ENEMY_STATUS.slow.speedMul);
    const plain = start();
    const enemy = foe(plain);
    plain.step(16, act({ attack: true }));
    expect(enemy.slowUntil).toBe(-Infinity);
    expect(enemy.ailments).toEqual(noAilments());
  });

  it("does not weaken a stronger slow still running", () => {
    const b = start({ sword: "frost", swords: { frost: 0 } });
    const enemy = foe(b);
    Object.assign(enemy, { slowUntil: 1e9, slowMul: 0.5 });
    b.step(16, act({ attack: true }));
    expect(enemy.slowMul).toBe(0.5);
  });

  it("caps slow and burn on a boss", () => {
    const b = start({ sword: "frost", swords: { frost: 0 } });
    const king = foe(b, "goblinKing");
    b.step(16, act({ attack: true }));
    expect(king.slowMul).toBe(ENEMY_STATUS.boss.slowSpeedMul);
    const fire = start({ hero: "flameDancer", skills: { ...DEFAULT_SAVE.skills, flameDancer: 3 } });
    const burned = foe(fire, "goblinKing");
    fire.step(16, act({ skill: true }));
    // One step of it has already passed.
    expect(burned.ailments.left.burn).toBe(ENEMY_STATUS.boss.ailmentMaxMs - 16);
  });

  it("does nothing to a boss between phases, and stops at its phase threshold", () => {
    const b = start();
    const king = foe(b, "goblinKing", 300);
    const floor = Math.floor(0.66 * BALANCE.enemies.goblinKing.maxHp);
    king.hp = floor + 1;
    inflict(king.ailments, { status: "burn", ms: 2000 });
    const events = run(b, 1400);
    expect(king.hp).toBe(floor);
    expect(ticks(events)).toBe(1);
  });

  it("pays the coins of an enemy that burns to death, and clears it", () => {
    const b = start({ accessory: "coinRing", accessories: ["coinRing"] });
    const enemy = foe(b, "brute", 300);
    enemy.hp = 2;
    inflict(enemy.ailments, { status: "burn", ms: 2000 });
    const events = run(b, ENEMY_STATUS.burn.tickMs);
    expect(events).toContainEqual({ type: "kill", enemy, coins: Math.round(BALANCE.enemies.brute.coins * 1.2) });
    expect(b.enemies).toEqual([]);
    // The corpse is pictured from the moment it fell.
    expect(b.sinceHit(enemy)).toBeLessThan(ENEMY_STATUS.burn.tickMs);
  });
});

describe("resistances", () => {
  const burnTaken = (resist: ReturnType<typeof hero>["resist"]): number => {
    const status = new HeroStatus(undefined, resist);
    let damage = 0;
    for (let t = 0; t < 20000; t += 20) {
      if (t % 400 === 0) status.apply("burn");
      damage += status.step(20, { x: 0, y: 0 }).damage;
    }
    return damage;
  };

  it("leave the resisted share of a status", () => {
    const plain = burnTaken(hero().resist);
    expect(burnTaken(hero({ wornArmor: "fireArmor", armors: ["fireArmor"] }).resist)).toBeCloseTo(plain * 0.25, -1);
  });

  it("slow the cold meter", () => {
    const meter = (patch: Partial<SaveData>): number => {
      const b = start(patch, null, 0, true);
      run(b, 10000);
      return b.statusViews()[0]!.level;
    };
    expect(meter({})).toBeCloseTo(10 * STATUS.cold.buildPerSec, 1);
    expect(meter({ accessory: "warmCharm", accessories: ["warmCharm"] })).toBeCloseTo(5 * STATUS.cold.buildPerSec, 1);
  });

  it("ice cleats never slip", () => {
    const ice = { ambient: null, relief: [], storm: false, zones: [{ kind: "icePatch" as const, x: 0, y: 0, w: 30, h: 17 }] };
    const b = new Battle(level, hero({ accessory: "iceCleats", accessories: ["iceCleats"] }), BALANCE, 0, 1, ice);
    b.step(16, act({ move: { x: 1, y: 0 } }));
    expect(b.hero.vx).toBe(hero().speed);
  });
});

describe("new hero skills", () => {
  it("fire ring damages and burns everything in its radius", () => {
    const b = start({ hero: "flameDancer" });
    const enemy = foe(b);
    b.step(16, act({ skill: true }));
    expect(enemy.hp).toBe(BALANCE.enemies.brute.maxHp - SKILLS.fireRing.damage[0]);
    expect(enemy.ailments.left.burn).toBeGreaterThan(0);
  });

  it("holy shield heals, hits nothing and blocks every blow until it runs out", () => {
    const b = start({ hero: "paladin" });
    const enemy = foe(b, "brute", 20);
    b.hero.hp = 50;
    const cast = b.step(16, act({ skill: true }));
    expect(cast.map((e) => e.type)).not.toContain("hit");
    expect(b.hero.hp).toBe(50 + SKILLS.holyShield.heal[0]);
    expect(enemy.hp).toBe(BALANCE.enemies.brute.maxHp);
    expect(b.shieldLeftMs).toBe(SKILLS.holyShield.shieldMs[0]);
    const during = run(b, SKILLS.holyShield.shieldMs[0] - 20);
    expect(during.map((e) => e.type)).not.toContain("hurt");
    expect(run(b, 4000).map((e) => e.type)).toContain("hurt");
  });
});

describe("items", () => {
  const use = (b: Battle): BattleEvent[] => b.step(16, act({ item: true }));

  it("antidote cures poison and burn, and is kept when there is nothing to cure", () => {
    const b = start({}, "antidote");
    expect(use(b)).toContainEqual({ type: "deny" });
    expect(b.hero.items).toBe(2);
    b.status.apply("poison");
    b.status.apply("burn");
    expect(use(b)).toContainEqual({ type: "item", item: "antidote" });
    expect(b.statusViews()).toEqual([]);
    expect(b.hero.items).toBe(1);
  });

  it("does nothing with none left", () => {
    const b = start({}, "antidote", 0);
    b.status.apply("poison");
    expect(use(b)).toContainEqual({ type: "deny" });
    expect(b.hero.items).toBe(0);
    expect(b.statusViews()).not.toEqual([]);
  });

  it("hot drink empties the cold meter and holds it for warmMs", () => {
    expect(use(start({}, "hotDrink"))).toContainEqual({ type: "deny" });
    const b = start({}, "hotDrink", 2, true);
    run(b, 5000);
    use(b);
    expect(b.statusViews()).toEqual([]);
    run(b, ITEMS.hotDrink.warmMs - 1000);
    expect(b.statusViews()).toEqual([]);
    expect(use(b)).toContainEqual({ type: "deny" });
    run(b, 4000);
    expect(b.statusViews()[0]?.id).toBe("cold");
    expect(b.hero.items).toBe(1);
  });

  it("bomb hurts everything in its radius and is kept with nothing in it", () => {
    const b = start({}, "bomb");
    const far = foe(b, "brute", ITEMS.bomb.radius + 10);
    expect(use(b)).toContainEqual({ type: "deny" });
    const near = foe(b, "brute", ITEMS.bomb.radius - 10);
    use(b);
    expect([near.hp, far.hp]).toEqual([BALANCE.enemies.brute.maxHp - ITEMS.bomb.damage, BALANCE.enemies.brute.maxHp]);
    expect(b.hero.items).toBe(1);
  });

  it("tonic multiplies damage until it runs out, on play time only", () => {
    const b = start({}, "tonic");
    use(b);
    expect(b.tonicLeftMs).toBe(ITEMS.tonic.durationMs);
    expect(use(b)).toContainEqual({ type: "deny" });
    const enemy = foe(b, "grunt");
    b.step(16, act({ attack: true }));
    expect(enemy.hp).toBe(BALANCE.enemies.grunt.maxHp - Math.round(hero().attackDamage * ITEMS.tonic.damageMul));
    // Hit stop holds the clock.
    const left = b.tonicLeftMs;
    b.step(HIT.stopMs, idle);
    expect(b.tonicLeftMs).toBe(left);
    away(b);
    run(b, ITEMS.tonic.durationMs);
    expect(b.tonicLeftMs).toBe(0);
  });
});
