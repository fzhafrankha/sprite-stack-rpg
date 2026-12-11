import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { HIT } from "../src/config/hit";
import { validateHit } from "../src/config/validate";
import { level01 } from "../src/data/levels/level01";
import { Battle, type BattleEvent, type Intent } from "../src/game/battle";
import { hopHeight } from "../src/game/hop";
import { parseLevel, type LevelDef } from "../src/game/level";

const level = parseLevel(level01);
const knight = BALANCE.heroes.knight;
const grunt = BALANCE.enemies.grunt;
const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const act = (over: Partial<Intent>): Intent => ({ ...idle, ...over });
const right = { x: 1, y: 0 };

function start(count = 1): Battle {
  const waves: LevelDef["waves"] = [[{ enemy: "grunt", count }]];
  const battle = new Battle(level, waves, BALANCE, 1);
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
    expect([HIT.freezeMs, HIT.chunkMs]).toEqual([100, 400]);
  });

  it("rejects bad values at load", () => {
    expect(() => validateHit({ ...HIT, freezeMs: -1 })).toThrow(/freezeMs/);
    expect(() => validateHit({ ...HIT, knockbackMs: 0 })).toThrow(/knockbackMs/);
    expect(() => validateHit({ ...HIT, knockbackMs: HIT.freezeMs + 1 })).toThrow(/knockbackMs/);
  });
});

describe("freeze on an enemy", () => {
  it("stops the windup timer without resetting it", () => {
    const b = start();
    place(b, grunt.attackRange);
    run(b, 200); // winding up
    const { ai } = b.enemies[0]!;
    swing(b);
    expect(b.frozen(b.enemies[0]!)).toBe(true);
    run(b, HIT.freezeMs - 20);
    expect(b.frozen(b.enemies[0]!)).toBe(true);
    expect(b.enemies[0]!.ai).toEqual(ai);
    run(b, 20);
    expect(b.frozen(b.enemies[0]!)).toBe(false);
    expect(b.enemies[0]!.ai).toEqual({ phase: "windup", timerMs: ai.timerMs - 20 });
  });

  it("only slides and does not turn while frozen, then chases again", () => {
    const b = start();
    place(b, 20);
    swing(b);
    const e = b.enemies[0]!;
    const { facing } = e;
    place(b, 0, 200);
    run(b, HIT.freezeMs - 20);
    expect(e.facing).toBe(facing);
    expect(e.vy).toBeCloseTo(0); // still the slide along x, not a chase towards the hero
    run(b, 40);
    expect(Math.hypot(e.vx, e.vy)).toBeCloseTo(grunt.speed);
  });

  it("leaves the other enemies running", () => {
    const b = start(2);
    const [a, c] = b.enemies;
    Object.assign(a!, { x: b.hero.x + 20, y: b.hero.y });
    Object.assign(c!, { x: b.hero.x, y: b.hero.y + 100 });
    swing(b);
    expect([b.frozen(a!), b.frozen(c!)]).toEqual([true, false]);
    expect(Math.hypot(c!.vx, c!.vy)).toBeCloseTo(grunt.speed);
  });

  it("restarts the freeze on a new hit instead of stacking", () => {
    const b = start();
    place(b, 20);
    b.enemies[0]!.hp = 100; // survives both hits
    swing(b);
    run(b, HIT.freezeMs / 2 - 20);
    b.step(20, act({ skill: true })); // second hit, half way through the first freeze
    run(b, HIT.freezeMs - 20);
    expect(b.frozen(b.enemies[0]!)).toBe(true);
    run(b, 20);
    expect(b.frozen(b.enemies[0]!)).toBe(false);
  });

  it("holds still while the battle is not stepped", () => {
    const b = start();
    place(b, 20);
    swing(b);
    expect(b.frozen(b.enemies[0]!)).toBe(true); // pausing means no step(), so nothing can expire
    expect(b.step(0, idle)).toEqual([]);
    expect(b.frozen(b.enemies[0]!)).toBe(true);
    expect(Number.isFinite(b.enemies[0]!.vx)).toBe(true);
  });
});

describe("freeze on the hero", () => {
  it("ignores movement, attack, skill, dash and potion until it ends", () => {
    const b = start();
    struck(b);
    const { hp, facing } = b.hero;
    const all = act({ move: { x: 0, y: -1 }, attack: true, skill: true, dash: true, potion: true });
    expect(run(b, HIT.freezeMs - 20, all)).toEqual([]);
    expect([b.hero.hp, b.hero.potions, b.hero.facing, b.dashing, b.skillReadyIn()]).toEqual([
      hp,
      1,
      facing,
      false,
      0,
    ]);
    expect(b.step(20, all).map((e) => e.type).slice(0, 4)).toEqual(["spin", "hit", "swing", "hit"]);
    expect(b.dashing).toBe(true);
  });

  it("restarts on a second strike", () => {
    const b = start(2);
    place(b, grunt.attackRange);
    Object.assign(b.enemies[1]!, { x: b.hero.x, y: b.hero.y + 200 });
    run(b, 60);
    Object.assign(b.enemies[1]!, { x: b.hero.x - grunt.attackRange, y: b.hero.y });
    run(b, grunt.windupMs - 60 + 20); // the first strike lands
    expect(b.hero.hp).toBe(knight.maxHp - grunt.damage);
    run(b, 60); // the second one lands inside the first freeze
    expect(b.hero.hp).toBe(knight.maxHp - 2 * grunt.damage);
    run(b, HIT.freezeMs - 40);
    expect(b.frozen(b.hero)).toBe(true); // the first freeze alone would be over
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
    while (b.frozen(e)) {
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
    run(b, HIT.chunkMs / 2 - 20);
    b.step(20, idle);
    const before = b.chunk(e); // half of the first chunk is left
    expect(before).toBeCloseTo(e.hp + knight.attackDamage / 2);
    b.step(0, act({ skill: true }));
    expect(b.chunk(e)).toBeCloseTo(before);
    run(b, HIT.chunkMs / 2);
    expect(b.chunk(e)).toBeCloseTo(e.hp + (before - e.hp) / 2);
  });

  it("never sits below the health after a potion", () => {
    const b = start();
    struck(b);
    run(b, HIT.freezeMs - 20);
    b.step(20, act({ potion: true }));
    expect(b.hero.hp).toBe(knight.maxHp);
    expect(b.chunk(b.hero)).toBe(b.hero.hp);
  });

  it("still expires after the hero died", () => {
    const b = start();
    b.hero.hp = grunt.damage;
    struck(b);
    expect([b.phase, b.chunk(b.hero)]).toEqual(["dead", grunt.damage]);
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
    expect([b.frozen(b.hero), b.chunk(b.hero)]).toEqual([false, knight.maxHp]);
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
