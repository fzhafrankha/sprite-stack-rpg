import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { FEEL } from "../src/config/feel";
import { HIT } from "../src/config/hit";
import { ENEMY_STATUS } from "../src/config/status";
import { Battle, type BattleEvent, type Intent } from "../src/game/battle";
import { resolveHero } from "../src/game/loadout";
import { DEFAULT_SAVE } from "../src/save/save";
import { gridOf, PILLARS } from "./helpers/grid";

const level = gridOf(PILLARS);
const knight = resolveHero(DEFAULT_SAVE, BALANCE);
const grunt = BALANCE.enemies.grunt;
const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const act = (over: Partial<Intent>): Intent => ({ ...idle, ...over });

function start(count = 1, potions = 1): Battle {
  const battle = new Battle(level, knight, BALANCE, potions);
  for (let i = 0; i < count; i++) battle.spawn("grunt", level.spawns[i % level.spawns.length]!);
  battle.step(16, idle); // hands out the spawn events
  return battle;
}

/** Puts every enemy at an offset from the hero. */
function place(battle: Battle, dx: number, dy = 0): void {
  for (const e of battle.enemies) Object.assign(e, { x: battle.hero.x + dx, y: battle.hero.y + dy });
}

function run(battle: Battle, ms: number, intent = idle): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let t = 0; t < ms; t += 20) events.push(...battle.step(20, intent));
  return events;
}

const types = (events: BattleEvent[]): string[] => events.map((e) => e.type);

describe("Battle aim", () => {
  it("swings at the nearest enemy in reach", () => {
    const b = start();
    place(b, 0, -20);
    const [swing] = b.step(16, act({ attack: true, move: { x: 1, y: 0 } }));
    expect(swing).toEqual({ type: "swing", aim: -Math.PI / 2 });
    expect(b.enemies[0]!.hp).toBe(grunt.maxHp - knight.attackDamage);
  });

  it("swings along the last move direction without a target", () => {
    const b = start();
    place(b, 200);
    b.step(16, act({ move: { x: 0, y: 1 } }));
    expect(b.step(16, act({ attack: true }))[0]).toEqual({ type: "swing", aim: Math.PI / 2 });
  });

  it("waits for the attack cooldown", () => {
    const b = start();
    place(b, 200);
    expect(types(run(b, knight.attackCooldownMs, act({ attack: true })))).toEqual(["swing"]);
    expect(types(b.step(20, act({ attack: true })))).toEqual(["swing"]);
  });
});

describe("Battle skill", () => {
  it("hits every enemy inside the radius and none outside", () => {
    const b = start(3);
    const [a, c, d] = b.enemies;
    Object.assign(a!, { x: b.hero.x + knight.skillRadius, y: b.hero.y });
    Object.assign(c!, { x: b.hero.x, y: b.hero.y - 30 });
    Object.assign(d!, { x: b.hero.x + knight.skillRadius + 5, y: b.hero.y });
    b.step(16, act({ skill: true }));
    const dealt = grunt.maxHp - knight.skillDamage;
    expect([a!.hp, c!.hp, d!.hp]).toEqual([dealt, dealt, grunt.maxHp]);
    expect(b.skillReadyIn()).toBe(knight.skillCooldownMs);
  });

  it("cooldown only runs while the battle is stepped", () => {
    const b = start();
    place(b, 200);
    b.step(16, act({ skill: true }));
    run(b, 1000);
    expect(b.skillReadyIn()).toBe(knight.skillCooldownMs - 1000);
  });
});

describe("Battle enemy strikes", () => {
  it("hurts a hero still in reach when the windup ends", () => {
    const b = start();
    place(b, grunt.attackRange);
    expect(types(run(b, grunt.windupMs + 40))).toEqual(["hurt"]);
    expect(b.hero.hp).toBe(knight.maxHp - grunt.damage);
  });

  it("misses a hero who left reach", () => {
    const b = start();
    place(b, grunt.attackRange);
    b.step(20, idle);
    place(b, grunt.attackRange + 10);
    run(b, grunt.windupMs + 40);
    expect(b.hero.hp).toBe(knight.maxHp);
  });

  it("misses a dashing hero", () => {
    const b = start();
    place(b, grunt.attackRange);
    run(b, grunt.windupMs - 40);
    run(b, 80, act({ dash: true }));
    expect(b.hero.hp).toBe(knight.maxHp);
  });

  it("dashes at dash speed along the facing for dashMs", () => {
    const b = start();
    place(b, 200);
    b.step(20, act({ dash: true }));
    expect([b.hero.vx, b.dashing]).toEqual([knight.dashSpeed, true]);
    run(b, knight.dashMs);
    expect([b.hero.vx, b.dashing]).toEqual([0, false]);
  });
});

describe("Battle potion", () => {
  it("heals and uses one up", () => {
    const b = start();
    b.hero.hp = 10;
    b.step(16, act({ potion: true }));
    expect([b.hero.hp, b.hero.potions]).toEqual([10 + BALANCE.potion.heal, 0]);
  });

  it("cannot revive a dead hero", () => {
    const b = start();
    place(b, grunt.attackRange);
    b.hero.hp = grunt.damage;
    expect(types(run(b, grunt.windupMs + 40))).toEqual(["hurt", "dead"]);
    b.step(16, act({ potion: true }));
    expect([b.phase, b.hero.hp, b.hero.potions]).toEqual(["dead", 0, 1]);
  });
});

describe("Battle spawn and finish", () => {
  it("pays coins per kill and announces a spawn on the next step", () => {
    const b = start();
    place(b, 20);
    b.enemies[0]!.hp = 1;
    const kill = b.step(16, act({ skill: true }));
    expect(types(kill)).toEqual(["skill", "hit", "kill"]);
    expect(kill[2]).toMatchObject({ coins: grunt.coins });
    const added = b.spawn("grunt", level.spawns[0]!);
    expect(b.enemies).toContain(added);
    while (b.hitStopped) b.step(20, idle);
    expect(b.step(16, idle)[0]).toEqual({ type: "spawn", enemy: added });
  });

  it("wins on finish, says so once, and then takes no more actions", () => {
    const b = start();
    place(b, 200);
    b.finish();
    expect(b.phase).toBe("won");
    expect(b.sinceEnd()).toBe(0);
    expect(types(b.step(16, act({ attack: true })))).toEqual(["won"]);
    expect(b.step(16, act({ attack: true }))).toEqual([]);
  });

  it("multiplies damage taken by the hero's damageTakenMul", () => {
    const b = new Battle(level, { ...knight, damageTakenMul: 0.5 }, BALANCE, 1);
    b.spawn("grunt", level.spawns[0]!);
    b.step(16, idle);
    place(b, grunt.attackRange);
    run(b, grunt.windupMs + 40);
    expect(b.hero.hp).toBe(knight.maxHp - grunt.damage / 2);
  });
});

describe("Battle walking", () => {
  /** Moves the body by its velocity, as the physics world does, then steps. */
  function walk(b: Battle, frames: number, intent: Intent): void {
    for (let i = 0; i < frames; i++) {
      b.hero.x += (b.hero.vx * 20) / 1000;
      b.hero.y += (b.hero.vy * 20) / 1000;
      b.step(20, intent);
    }
  }
  const east = act({ move: { x: 1, y: 0 } });

  it("counts the ground covered by the unit itself", () => {
    const b = start();
    place(b, 200);
    expect(b.walking(b.hero)).toBe(false);
    walk(b, 11, east); // the first step only sets the velocity
    expect(b.hero.walked).toBeCloseTo((knight.speed * 200) / 1000);
    expect(b.walking(b.hero)).toBe(true);
  });

  it("stands the moment the unit stops asking to move", () => {
    const b = start();
    place(b, 200);
    walk(b, 5, east);
    walk(b, 1, idle);
    expect(b.walking(b.hero)).toBe(false);
  });

  it("rides over a frame without physics movement but not over a wall", () => {
    const b = start();
    place(b, 200);
    walk(b, 5, east);
    const walked = b.hero.walked;
    b.step(8, east); // a display faster than the physics rate
    expect(b.walking(b.hero)).toBe(true);
    run(b, FEEL.walkHoldMs, east); // the body no longer moves
    expect(b.walking(b.hero)).toBe(false);
    expect(b.hero.walked).toBe(walked);
  });

  it("ignores knockback and hit stop", () => {
    const b = start();
    place(b, 20);
    b.step(16, act({ attack: true }));
    const enemy = b.enemies[0]!;
    const walked = enemy.walked;
    while (b.sinceHit(enemy) < HIT.knockbackMs) {
      expect(b.walking(enemy)).toBe(false);
      if (!b.hitStopped) enemy.x += (enemy.vx * 20) / 1000; // bodies hold during the stop
      b.step(20, idle);
    }
    expect(enemy.walked).toBe(walked);
  });
});

describe("Battle holds", () => {
  const as = (hero: "warden" | "stormCaller"): typeof knight => resolveHero({ ...structuredClone(DEFAULT_SAVE), hero }, BALANCE);

  function cast(hero: "warden" | "stormCaller", kind: "grunt" | "goblinKing" = "grunt"): { b: Battle; events: BattleEvent[] } {
    const b = new Battle(level, as(hero), BALANCE, 0);
    b.spawn(kind, level.spawns[0]!);
    b.step(16, idle);
    place(b, 20);
    return { b, events: b.step(16, act({ skill: true })) };
  }

  it.each([["warden", "frozen"], ["stormCaller", "stunned"]] as const)("%s holds: no move, no strike, then lets go", (hero, held) => {
    const { b } = cast(hero);
    const [e] = b.enemies;
    expect(b.holdOf(e!)).toBe(held);
    run(b, HIT.knockbackMs);
    const brain = { ...e!.brain };
    const events = run(b, as(hero).skillHoldMs - HIT.knockbackMs - 40);
    expect([e!.vx, e!.vy, e!.brain]).toEqual([0, 0, brain]);
    expect(types(events)).not.toContain("hurt");
    run(b, 200);
    expect(b.holdOf(e!)).toBeNull();
  });

  it("holds a boss no longer than the cap", () => {
    for (const hero of ["warden", "stormCaller"] as const) {
      const { b } = cast(hero, "goblinKing");
      const [boss] = b.enemies;
      expect(b.holdOf(boss!)).not.toBeNull();
      run(b, HIT.stopMs + ENEMY_STATUS.boss.holdMaxMs + 40);
      expect(b.holdOf(boss!)).toBeNull();
      expect(boss!.hp).toBeLessThan(BALANCE.enemies.goblinKing.maxHp);
    }
  });

  it("stops the warning of a held enemy, so its slam does not land while it is frozen", () => {
    const b = new Battle(level, as("warden"), BALANCE, 0);
    b.god = true;
    b.spawn("brute", level.spawns[0]!);
    b.step(16, idle);
    place(b, 20);
    for (let i = 0; i < 200 && b.hazards.length === 0; i++) b.step(20, idle);
    const left = b.hazards[0]!.leftMs;
    b.step(20, act({ skill: true }));
    run(b, 200);
    expect(b.hazards[0]?.leftMs).toBe(left);
  });

  it("sends the chain's points with the cast, in jump order", () => {
    const { b, events } = cast("stormCaller");
    const skill = events.find((e) => e.type === "skill");
    expect(skill).toMatchObject({ skill: "chainLightning", chain: [{ x: b.hero.x + 20, y: b.hero.y }] });
  });
});
