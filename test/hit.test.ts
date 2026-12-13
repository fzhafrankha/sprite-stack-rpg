import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { HIT } from "../src/config/hit";
import { validateHit } from "../src/config/validate";
import { Battle, type BattleEvent, type Intent } from "../src/game/battle";
import { hopHeight } from "../src/game/hop";
import { resolveHero } from "../src/game/loadout";
import { DEFAULT_SAVE } from "../src/save/save";
import { gridOf, PILLARS } from "./helpers/grid";

const level = gridOf(PILLARS);
// The plain knockback: the iron sword's extra push is tested with the sword effects.
const knight = { ...resolveHero(DEFAULT_SAVE, BALANCE), knockbackMul: 1 };
const grunt = BALANCE.enemies.grunt;
const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const act = (over: Partial<Intent>): Intent => ({ ...idle, ...over });
const right = { x: 1, y: 0 };

function start(count = 1): Battle {
  const battle = new Battle(level, knight, BALANCE, 1);
  for (let i = 0; i < count; i++) battle.spawn("grunt", level.spawns[i % level.spawns.length]!);
  battle.step(16, idle);
  return battle;
}

function place(battle: Battle, dx: number, dy = 0): void {
  for (const e of battle.enemies) Object.assign(e, { x: battle.hero.x + dx, y: battle.hero.y + dy });
}

function run(battle: Battle, ms: number, intent = idle, dt = 20): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let t = 0; t < ms; t += dt) events.push(...battle.step(dt, intent));
  return events;
}

/** Runs out the hit stop, ending exactly on its last millisecond. */
function release(battle: Battle, intent = idle): BattleEvent[] {
  return run(battle, HIT.stopMs, intent, 10);
}

/** Steps until the grunt's strike lands; returns that step's events. */
function struck(battle: Battle, intent = idle): BattleEvent[] {
  place(battle, grunt.attackRange);
  for (let i = 0; i < 200; i++) {
    const events = battle.step(20, intent);
    if (events.some((e) => e.type === "hurt")) return events;
  }
  throw new Error("no strike");
}

/** One melee hit on the first enemy. */
function swing(battle: Battle, dt = 20): BattleEvent[] {
  return battle.step(dt, act({ attack: true }));
}

describe("hit config", () => {
  it("holds the owner's timings", () => {
    expect([HIT.stopMs, HIT.chunkMs, HIT.knockbackPx, HIT.knockbackMs]).toEqual([70, 400, 20, 100]);
  });

  it("rejects bad values at load", () => {
    expect(() => validateHit({ ...HIT, stopMs: -1 })).toThrow(/stopMs/);
    expect(() => validateHit({ ...HIT, knockbackMs: 0 })).toThrow(/knockbackMs/);
  });
});

describe("hit stop", () => {
  const all = act({ move: { x: 0, y: -1 }, attack: true, skill: true, dash: true, potion: true });

  /** Everything the stop must hold. */
  const snapshot = (b: Battle): unknown =>
    structuredClone({
      hero: b.hero,
      enemies: b.enemies,
      since: [b.sinceHit(b.hero), b.skillReadyIn(), b.sinceEnd(), b.dashing],
      chunks: [b.hero, ...b.enemies].map((u) => b.chunk(u)),
    });

  it.each(["enemy", "hero"])("holds the whole battle for stopMs when the %s is hit", (who) => {
    const b = start(2);
    place(b, 200);
    Object.assign(b.enemies[0]!, { x: b.hero.x + 20, y: b.hero.y });
    if (who === "enemy") swing(b);
    else struck(b);
    expect(b.hitStopped).toBe(true);
    const held = snapshot(b);
    expect(run(b, HIT.stopMs - 10, all, 10)).toEqual([]);
    expect([b.hitStopped, snapshot(b)]).toEqual([true, held]);
    expect(b.step(10, all)).toEqual([]); // the last 10 ms of the stop
    expect([b.hitStopped, snapshot(b)]).toEqual([false, held]);
    b.step(20, idle);
    expect(snapshot(b)).not.toEqual(held);
  });

  it("is one stop for several hits in the same step", () => {
    const b = start(2);
    place(b, 20);
    expect(b.step(20, act({ attack: true, skill: true })).filter((e) => e.type === "hit")).toHaveLength(3);
    release(b);
    expect(b.hitStopped).toBe(false);
  });

  it("does not start without a landed hit, and a new battle has none", () => {
    const b = start();
    place(b, 200);
    swing(b);
    expect([b.hitStopped, start().hitStopped]).toEqual([false, false]);
  });

  it("stays while the battle is not stepped", () => {
    const b = start();
    place(b, 20);
    swing(b);
    b.step(0, idle);
    expect(b.hitStopped).toBe(true);
  });

  it("takes no AI time from the actor that was hit", () => {
    const b = start();
    place(b, grunt.attackRange);
    run(b, 200); // winding up
    const { timerMs } = b.enemies[0]!.brain;
    swing(b);
    release(b);
    b.step(20, idle);
    expect(b.enemies[0]!.brain).toMatchObject({ phase: "windup", timerMs: timerMs - 40 }); // the hit step and this one
  });

  it("takes no action from a hero who was hit, but the push beats walking and dashing", () => {
    const b = start();
    b.enemies[0]!.hp = 1000; // the level must not end on the hero's counter-attack
    struck(b);
    release(b);
    const events = b.step(20, all);
    expect(events.map((e) => e.type)).toContain("skill");
    expect(events.map((e) => e.type)).toContain("swing");
    expect([b.dashing, b.hero.potions, b.hero.facing]).toEqual([true, 0, -Math.PI / 2]);
    expect(b.hero.vx).toBeLessThan(0);
    expect(b.hero.vy).toBeCloseTo(0);
  });
});

describe("knockback", () => {
  it.each([20, 1000 / 60, 1000 / 30])("pushes an enemy knockbackPx away from the hero at %f ms frames", (dt) => {
    const b = start();
    place(b, 12, 16);
    let x = 0;
    let y = 0;
    swing(b, dt);
    const e = b.enemies[0]!;
    while (b.hitStopped) b.step(dt, idle); // the velocity of the hit step is applied afterwards
    while (b.sinceHit(e) < HIT.knockbackMs - 1e-6) {
      x += (e.vx * dt) / 1000;
      y += (e.vy * dt) / 1000;
      b.step(dt, idle);
    }
    expect(x).toBeCloseTo(HIT.knockbackPx * 0.6);
    expect(y).toBeCloseTo(HIT.knockbackPx * 0.8);
  });

  it("pushes the hero away from the striker, overriding the movement of that frame", () => {
    const b = start();
    struck(b, act({ move: right })); // the grunt stands to the right
    expect(b.hero.vx).toBeLessThan(0);
    expect(b.hero.vy).toBeCloseTo(0);
    release(b);
    run(b, HIT.knockbackMs - 20, act({ move: right }));
    expect(b.hero.vx).toBeLessThanOrEqual(0);
    run(b, 20, act({ move: right }));
    expect(b.hero.vx).toBeCloseTo(knight.speed); // slide over, control back
  });

  it("pushes along the attacker's facing when the two overlap", () => {
    const b = start();
    place(b, 0);
    b.hero.facing = -Math.PI / 2;
    swing(b);
    expect(b.enemies[0]!.vx).toBeCloseTo(0);
    expect(b.enemies[0]!.vy).toBeLessThan(0);
  });
});

describe("white health chunk", () => {
  it("shrinks linearly to the current health over chunkMs", () => {
    const b = start();
    place(b, 20);
    expect(b.chunk(b.enemies[0]!)).toBe(grunt.maxHp);
    swing(b);
    const e = b.enemies[0]!;
    const lost = knight.attackDamage;
    expect([e.hp, b.chunk(e)]).toEqual([grunt.maxHp - lost, grunt.maxHp]);
    release(b);
    run(b, HIT.chunkMs / 4);
    expect(b.chunk(e)).toBeCloseTo(e.hp + lost * 0.75);
    run(b, HIT.chunkMs / 4);
    expect(b.chunk(e)).toBeCloseTo(e.hp + lost * 0.5);
    run(b, HIT.chunkMs / 2 - 20);
    expect(b.chunk(e)).toBeGreaterThan(e.hp);
    run(b, 20);
    expect(b.chunk(e)).toBe(e.hp);
  });

  it("goes on from where it was on a further hit, then takes chunkMs again", () => {
    const b = start();
    place(b, 20);
    const e = b.enemies[0]!;
    e.hp = 100;
    swing(b);
    release(b);
    run(b, HIT.chunkMs / 2 - 20);
    b.step(20, idle);
    const before = b.chunk(e); // half of the first chunk is left
    expect(before).toBeCloseTo(e.hp + knight.attackDamage / 2);
    b.step(0, act({ skill: true }));
    expect(b.chunk(e)).toBeCloseTo(before);
    release(b);
    run(b, HIT.chunkMs / 2);
    expect(b.chunk(e)).toBeCloseTo(e.hp + (before - e.hp) / 2);
  });

  it("never sits below the health after a potion", () => {
    const b = start();
    struck(b);
    release(b);
    b.step(20, act({ potion: true }));
    expect(b.hero.hp).toBe(knight.maxHp);
    expect(b.chunk(b.hero)).toBe(b.hero.hp);
  });

  it("still expires after the hero died", () => {
    const b = start();
    b.hero.hp = grunt.damage;
    struck(b);
    expect([b.phase, b.chunk(b.hero)]).toEqual(["dead", grunt.damage]);
    release(b);
    run(b, HIT.chunkMs);
    expect(b.chunk(b.hero)).toBe(0);
  });
});

describe("damage amounts", () => {
  it("reports the health actually lost, also for a killing blow", () => {
    const b = start();
    place(b, 20);
    b.enemies[0]!.hp = 5;
    expect(swing(b).slice(0, 3)).toMatchObject([{ type: "swing" }, { type: "hit", amount: 5 }, { type: "kill" }]);
  });

  it("reports a strike on the hero, also the fatal one", () => {
    const b = start();
    expect(struck(b)).toEqual([{ type: "hurt", amount: grunt.damage }]);
    run(b, 2000);
    b.hero.hp = 3;
    expect(struck(b)).toEqual([{ type: "hurt", amount: 3 }, { type: "dead" }]);
  });

  it("gives no feedback to a dashing hero", () => {
    const b = start();
    place(b, grunt.attackRange);
    run(b, grunt.windupMs - 40);
    expect(run(b, 80, act({ dash: true }))).toEqual([]);
    expect([b.hitStopped, b.chunk(b.hero)]).toEqual([false, knight.maxHp]);
  });
});

describe("time since the hit", () => {
  it("is endless before a hit, restarts on one and stands still without steps", () => {
    const b = start();
    place(b, 20);
    const e = b.enemies[0]!;
    expect(b.sinceHit(e)).toBe(Infinity);
    swing(b);
    expect(b.sinceHit(e)).toBe(0);
    release(b);
    run(b, 60);
    expect(b.sinceHit(e)).toBe(60);
    expect(b.sinceHit(e)).toBe(60); // paused: no step, no time
  });

  it("keeps running for a killed enemy, so its last flash can end", () => {
    const b = start(2);
    place(b, 200);
    const dead = b.enemies[0]!;
    Object.assign(dead, { x: b.hero.x + 20, y: b.hero.y });
    dead.hp = 1;
    swing(b);
    expect(b.enemies).not.toContain(dead);
    release(b);
    run(b, 100);
    expect(b.sinceHit(dead)).toBe(100);
  });
});

describe("hop", () => {
  it("goes up once and comes back down", () => {
    expect([0, 75, 150, 200, Infinity].map((t) => hopHeight(t, 4, 150))).toEqual([0, 4, 0, 0, 0]);
    expect(hopHeight(37.5, 4, 150)).toBeCloseTo(3);
  });
});
