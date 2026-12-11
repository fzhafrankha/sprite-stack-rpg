import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { HIT } from "../src/config/hit";
import { validateHit } from "../src/config/validate";
import { level01 } from "../src/data/levels/level01";
import { Battle, type BattleEvent, type Intent } from "../src/game/battle";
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
    expect([HIT.freezeMs, HIT.chunkMs]).toEqual([300, 400]);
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
    expect(b.enemies[0]!.ai).toEqual(ai);
    run(b, 20);
    expect(b.frozen(b.enemies[0]!)).toBe(false);
    expect(b.enemies[0]!.ai).toEqual({ phase: "windup", timerMs: ai.timerMs - 20 });
  });

  it("does not move or turn while frozen, then chases again", () => {
    const b = start();
    place(b, 20);
    swing(b);
    run(b, HIT.knockbackMs);
    place(b, 0, 200);
    const { facing } = b.enemies[0]!;
    b.step(20, idle);
    expect([b.enemies[0]!.vx, b.enemies[0]!.vy, b.enemies[0]!.facing]).toEqual([0, 0, facing]);
    run(b, HIT.freezeMs);
    expect(Math.hypot(b.enemies[0]!.vx, b.enemies[0]!.vy)).toBeCloseTo(grunt.speed);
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
    run(b, 200);
    b.step(20, act({ skill: true })); // second hit, 220 ms after the first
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
    run(b, 100);
    Object.assign(b.enemies[1]!, { x: b.hero.x - grunt.attackRange, y: b.hero.y });
    run(b, grunt.windupMs - 100 + 20); // the first strike lands
    expect(b.hero.hp).toBe(knight.maxHp - grunt.damage);
    run(b, 100); // the second one lands
    expect(b.hero.hp).toBe(knight.maxHp - 2 * grunt.damage);
    run(b, HIT.freezeMs - 40);
    expect(b.frozen(b.hero)).toBe(true);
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
    for (let t = 0; t < HIT.freezeMs - dt; t += dt) {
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
    run(b, HIT.knockbackMs, act({ move: right }));
    expect(b.hero.vx).toBeCloseTo(0);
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
  it("shows the lost part for chunkMs", () => {
    const b = start();
    place(b, 20);
    expect(b.chunk(b.enemies[0]!)).toBe(grunt.maxHp);
    swing(b);
    const e = b.enemies[0]!;
    expect([e.hp, b.chunk(e)]).toEqual([grunt.maxHp - knight.attackDamage, grunt.maxHp]);
    run(b, HIT.chunkMs - 20);
    expect(b.chunk(e)).toBe(grunt.maxHp);
    run(b, 20);
    expect(b.chunk(e)).toBe(e.hp);
  });

  it("extends the same chunk on a further hit inside the window", () => {
    const b = start();
    struck(b);
    run(b, 100);
    b.step(20, idle);
    const e = b.enemies[0]!;
    e.ai = { phase: "windup", timerMs: 20 };
    Object.assign(e, { x: b.hero.x + grunt.attackRange, y: b.hero.y });
    run(b, HIT.freezeMs); // a second strike lands within 400 ms of the first
    expect(b.hero.hp).toBe(knight.maxHp - 2 * grunt.damage);
    expect(b.chunk(b.hero)).toBe(knight.maxHp);
  });

  it("never sits below the health after a potion", () => {
    const b = start();
    struck(b);
    run(b, HIT.freezeMs - 20);
    b.step(20, act({ potion: true }));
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
