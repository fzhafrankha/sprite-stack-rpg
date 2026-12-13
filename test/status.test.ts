import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { STATUS, STORM } from "../src/config/status";
import { Battle, type BattleEvent, type Intent } from "../src/game/battle";
import { resolveHero } from "../src/game/loadout";
import { HeroStatus, STATUS_LABEL, type StatusEnv } from "../src/game/status";
import { MAX_FRAME_MS } from "../src/game/time";
import { DEFAULT_SAVE } from "../src/save/save";
import type { Vec } from "../src/types/shared";
import type { ZoneKind } from "../src/types/status";
import { gridOf } from "./helpers/grid";

const DT = 16;
/** Feet in tile (1,1), inside every test zone, and in tile (6,1), outside it. */
const IN: Vec = { x: 24, y: 24 };
const OUT: Vec = { x: 104, y: 24 };
const zone = (kind: ZoneKind): StatusEnv => ({ ambient: null, relief: [], storm: false, zones: [{ kind, x: 1, y: 1, w: 2, h: 2 }] });
const PEAKS: StatusEnv = { ambient: "cold", relief: ["campfire"], storm: false, zones: [{ kind: "campfire", x: 1, y: 1, w: 2, h: 2 }] };

/** Runs ms of play and returns the summed damage and the last step's speed and slide. */
function run(status: HeroStatus, ms: number, at: Vec): { damage: number; speedMul: number; slide: number; sink: number } {
  let damage = 0;
  let last = { speedMul: 1, slide: 0, sink: 0 };
  for (let t = 0; t < ms; t += DT) {
    const step = status.step(Math.min(DT, ms - t), at);
    damage += step.damage;
    last = { speedMul: step.speedMul, slide: step.slide, sink: step.sink };
  }
  return { damage, ...last };
}

const ticks = (def: { durationMs: number; tickMs: number; damage: number }): number => Math.floor(def.durationMs / def.tickMs) * def.damage;

describe("damage over time", () => {
  it.each(["poison", "burn"] as const)("%s ticks for its duration and then ends", (id) => {
    const status = new HeroStatus();
    status.apply(id);
    expect(status.views()).toEqual([{ id, label: STATUS_LABEL[id], level: 1 }]);
    expect(run(status, STATUS[id].durationMs + 2000, OUT).damage).toBe(ticks(STATUS[id]));
    expect(status.views()).toEqual([]);
  });

  it("is refreshed by a new dose, not stacked, and keeps its rhythm", () => {
    const status = new HeroStatus();
    status.apply("poison");
    let damage = 0;
    for (let t = 0; t < 3000; t += DT) {
      status.apply("poison");
      damage += status.step(Math.min(DT, 3000 - t), OUT).damage;
    }
    expect(damage).toBe((3000 / STATUS.poison.tickMs) * STATUS.poison.damage);
  });

  it.each([
    ["cursedPool", "poison"],
    ["brazierFire", "burn"],
  ] as const)("a %s zone puts %s on a hero standing in it only", (kind, id) => {
    const status = new HeroStatus(zone(kind));
    run(status, 100, OUT);
    expect(status.views()).toEqual([]);
    run(status, 100, IN);
    expect(status.views().map((v) => v.id)).toEqual([id]);
  });
});

describe("slow and ice", () => {
  it("slows for its duration", () => {
    const status = new HeroStatus();
    status.apply("slow");
    expect(run(status, 100, OUT).speedMul).toBe(STATUS.slow.speedMul);
    expect(run(status, STATUS.slow.durationMs, OUT).speedMul).toBe(1);
  });

  it("makes the hero slide only while on the ice", () => {
    const status = new HeroStatus(zone("icePatch"));
    expect(run(status, DT, IN).slide).toBeCloseTo(1 - STATUS.ice.grip);
    expect(run(status, DT, OUT).slide).toBe(0);
    expect(status.views()).toEqual([]);
  });
});

describe("cold", () => {
  const fullMs = 1000 / STATUS.cold.buildPerSec;

  it("builds up away from the fire, then slows and hurts once full", () => {
    const status = new HeroStatus(PEAKS);
    expect(run(status, fullMs / 2, OUT)).toMatchObject({ damage: 0, speedMul: 1 });
    expect(status.views()).toEqual([{ id: "cold", label: "Freezing", level: 0.5 }]);
    run(status, fullMs / 2 + DT, OUT);
    const full = run(status, STATUS.cold.tickMs * 3, OUT);
    expect(full.speedMul).toBe(STATUS.cold.speedMul);
    expect(full.damage).toBe(3 * STATUS.cold.damage);
  });

  it("is warmed away inside a campfire's ring", () => {
    const status = new HeroStatus(PEAKS);
    run(status, fullMs + 100, OUT);
    expect(run(status, DT, IN)).toMatchObject({ damage: 0, speedMul: 1 });
    run(status, 1000 / STATUS.cold.warmPerSec, IN);
    expect(status.views()).toEqual([]);
  });

  it("never touches a biome without it", () => {
    const status = new HeroStatus(zone("campfire"));
    run(status, fullMs * 2, OUT);
    expect(status.views()).toEqual([]);
  });
});

describe("heat", () => {
  const fullMs = 1000 / STATUS.heat.buildPerSec;
  const desert = (kind: ZoneKind): StatusEnv => ({ ambient: "heat", relief: ["oasis", "shade"], storm: false, zones: [{ kind, x: 1, y: 1, w: 2, h: 2 }] });

  it("builds in the desert, then slows and hurts once full", () => {
    const status = new HeroStatus(desert("oasis"));
    run(status, fullMs / 2, OUT);
    expect(status.views()).toEqual([{ id: "heat", label: "Overheating", level: 0.5 }]);
    run(status, fullMs / 2 + DT, OUT);
    const full = run(status, STATUS.heat.tickMs * 3, OUT);
    expect(full.speedMul).toBe(STATUS.heat.speedMul);
    expect(full.damage).toBe(3 * STATUS.heat.damage);
  });

  it.each(["oasis", "shade"] as const)("is cooled away in the %s", (kind) => {
    const status = new HeroStatus(desert(kind));
    run(status, fullMs + 100, OUT);
    expect(run(status, DT, IN)).toMatchObject({ damage: 0, speedMul: 1 });
    run(status, 1000 / STATUS.heat.coolPerSec, IN);
    expect(status.views()).toEqual([]);
  });

  it("builds slower under a resistance, and a hot drink does nothing for it", () => {
    const status = new HeroStatus(desert("oasis"), { cold: 1, poison: 1, burn: 1, heat: 0.5 });
    expect(status.warm(5000)).toBe(false);
    run(status, fullMs, OUT);
    expect(status.views()).toMatchObject([{ id: "heat", level: 0.5 }]);
    status.clear();
    expect(status.views()).toEqual([]);
  });
});

describe("quicksand", () => {
  const { speedMul, sunkSpeedMul, sinkMs, riseMs, tickMs, damage } = STATUS.quicksand;

  it("slows, sinks the hero deeper the longer he stays, and hurts once he is under", () => {
    const status = new HeroStatus(zone("quicksand"));
    expect(run(status, DT, IN).speedMul).toBeCloseTo(speedMul, 1);
    const half = run(status, sinkMs / 2 - DT, IN);
    expect(half.sink).toBeCloseTo(0.5);
    expect(half.speedMul).toBeCloseTo((speedMul + sunkSpeedMul) / 2);
    expect(half.damage).toBe(0);
    expect(run(status, sinkMs / 2 + DT, IN)).toMatchObject({ sink: 1, speedMul: sunkSpeedMul });
    expect(run(status, tickMs * 3, IN).damage).toBe(3 * damage);
    expect(status.views()).toEqual([]);
  });

  it("lets him rise once out, at full speed and unhurt", () => {
    const status = new HeroStatus(zone("quicksand"));
    run(status, sinkMs * 2, IN);
    expect(run(status, riseMs / 2, OUT)).toMatchObject({ damage: 0, speedMul: 1 });
    expect(status.sink).toBeCloseTo(0.5);
    run(status, riseMs / 2 + DT, OUT);
    expect(status.sink).toBe(0);
    run(status, sinkMs, IN);
    status.clear();
    expect(status.sink).toBe(0);
  });
});

describe("views", () => {
  it("keep one order, name each status in text, and are the same list until something changes", () => {
    const status = new HeroStatus({ ambient: "cold", relief: ["campfire"], storm: false, zones: [] });
    status.apply("slow");
    status.apply("burn");
    status.apply("poison");
    run(status, DT, OUT);
    const views = status.views();
    expect(views.map((v) => v.id)).toEqual(["poison", "burn", "slow", "cold"]);
    expect(views.every((v) => v.label === STATUS_LABEL[v.id] && v.level > 0 && v.level <= 1)).toBe(true);
    expect(status.views()).toBe(views);
    run(status, 1000, OUT);
    expect(status.views()).not.toBe(views);
  });

  it("are empty after clear", () => {
    const status = new HeroStatus({ ambient: "cold", relief: ["campfire"], storm: false, zones: [] });
    status.apply("poison");
    run(status, 1000, OUT);
    status.clear();
    expect(status.views()).toEqual([]);
    expect(run(status, DT, OUT)).toEqual({ damage: 0, speedMul: 1, slide: 0, sink: 0 });
  });
});

describe("in the battle", () => {
  const OPEN = gridOf(["#".repeat(30), ...Array.from({ length: 7 }, (_, i) => (i === 3 ? "#....P.......................#" : `#${".".repeat(28)}#`)), "#".repeat(30)]);
  const hero = resolveHero(DEFAULT_SAVE, BALANCE);
  const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
  const right: Intent = { ...idle, move: { x: 1, y: 0 } };
  const under = (kind: ZoneKind): StatusEnv => ({ ambient: null, relief: [], storm: false, zones: [{ kind, x: 0, y: 0, w: 30, h: 9 }] });
  const fight = (env?: StatusEnv): Battle => new Battle(OPEN, hero, BALANCE, 0, 1, env);
  const step = (battle: Battle, ms: number, intent: Intent = idle): BattleEvent[] => {
    const out: BattleEvent[] = [];
    for (let t = 0; t < ms; t += DT) out.push(...battle.step(DT, intent));
    return out;
  };

  it("takes tick damage through armor, without hit stop or knockback", () => {
    const battle = fight(under("brazierFire"));
    battle.damageTakenMul = 0.64;
    const events = step(battle, STATUS.burn.tickMs + DT);
    expect(events).toEqual([{ type: "tick", amount: Math.round(STATUS.burn.damage * 0.64) }]);
    expect(battle.hero.hp).toBe(hero.maxHp - 2);
    expect(battle.hitStopped).toBe(false);
    expect(battle.hero.vx).toBe(0);
  });

  it("can die of it, and the statuses are gone with the fight", () => {
    const battle = fight(under("cursedPool"));
    battle.hero.hp = 1;
    const events = step(battle, STATUS.poison.tickMs + DT);
    expect(events.map((e) => e.type)).toContain("dead");
    expect(battle.statusViews()).toEqual([]);
  });

  it("walks slower when slowed, and dashes as fast as ever", () => {
    const battle = fight();
    battle.status.apply("slow");
    battle.step(DT, right);
    expect(battle.hero.vx).toBeCloseTo(hero.speed * STATUS.slow.speedMul);
    battle.step(DT, { ...right, dash: true });
    expect(battle.hero.vx).toBe(hero.dashSpeed);
  });

  it("dashes out of quicksand at full speed, however deep", () => {
    const battle = fight(under("quicksand"));
    step(battle, STATUS.quicksand.sinkMs + DT, right);
    expect(battle.hero.vx).toBeCloseTo(hero.speed * STATUS.quicksand.sunkSpeedMul);
    battle.step(DT, { ...right, dash: true });
    expect(battle.hero.vx).toBe(hero.dashSpeed);
  });

  it("speeds up and stops slowly on ice", () => {
    const battle = fight(under("icePatch"));
    battle.step(DT, right);
    expect(battle.hero.vx).toBeGreaterThan(0);
    expect(battle.hero.vx).toBeLessThan(hero.speed / 2);
    step(battle, 2000, right);
    expect(battle.hero.vx).toBeCloseTo(hero.speed, 0);
    battle.step(DT, idle);
    expect(battle.hero.vx).toBeGreaterThan(hero.speed / 2);
  });

  it("dashes as far on ice as off it, then glides no faster than a walk", () => {
    const dash = (env?: StatusEnv): { px: number; after: number } => {
      const battle = fight(env);
      battle.step(DT, { ...idle, dash: true });
      let px = 0;
      while (battle.dashing) {
        px += (battle.hero.vx * DT) / 1000;
        battle.step(DT, idle);
      }
      return { px, after: battle.hero.vx };
    };
    const ice = dash(under("icePatch"));
    expect(ice.px).toBeCloseTo(dash().px);
    expect(ice.after).toBeGreaterThan(0);
    expect(ice.after).toBeLessThanOrEqual(hero.speed);
  });

  it("is slowed by the ice shaman's shard, but not through a dash", () => {
    const shot = (dash: boolean): Battle => {
      const battle = fight();
      battle.spawn("iceShaman", { x: battle.hero.x + 90, y: battle.hero.y });
      let seen: BattleEvent | undefined;
      for (let t = 0; t < 5000 && !seen; t += DT) seen = battle.step(DT, idle).find((e) => e.type === "shoot");
      expect(seen?.type === "shoot" && seen.projectile.model).toBe("iceShard");
      for (let t = 0; t < 2000 && battle.projectiles.length > 0; t += DT) {
        const near = battle.projectiles.some((p) => Math.abs(p.x - battle.hero.x) < 14);
        battle.step(DT, { ...idle, dash: dash && near });
      }
      return battle;
    };
    expect(shot(false).statusViews().map((v) => v.id)).toEqual(["slow"]);
    expect(shot(true).statusViews()).toEqual([]);
  });

  it("holds every status through a hit stop", () => {
    const battle = fight();
    battle.status.apply("poison");
    battle.spawn("grunt", { x: battle.hero.x + 20, y: battle.hero.y });
    battle.step(DT, { ...idle, attack: true });
    expect(battle.hitStopped).toBe(true);
    const before = battle.statusViews();
    while (battle.hitStopped) battle.step(DT, idle);
    expect(battle.statusViews()).toBe(before);
  });
});

describe("sandstorm push", () => {
  const OPEN = gridOf(["#".repeat(30), ...Array.from({ length: 7 }, (_, i) => (i === 3 ? "#..............P.............#" : `#${".".repeat(28)}#`)), "#".repeat(30)]);
  const hero = resolveHero(DEFAULT_SAVE, BALANCE);
  const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
  const env = (storm: boolean): StatusEnv => ({ ambient: null, relief: [], zones: [], storm });
  /** A battle whose clock stands at ms after that step. */
  const at = (ms: number, storm = true): Battle => {
    const battle = new Battle(OPEN, hero, BALANCE, 0, 1, env(storm));
    battle.step(ms, idle);
    return battle;
  };
  const blowAt = STORM.everyMs - STORM.blowMs + DT;

  it("pushes the hero only while it blows, one way and then the other", () => {
    expect(at(DT).hero.vx).toBe(0);
    expect(at(STORM.everyMs - STORM.blowMs - STORM.warnMs + DT).hero.vx).toBe(0);
    expect(at(blowAt).hero.vx).toBe(STORM.pushPxPerSec);
    expect(at(blowAt + STORM.everyMs).hero.vx).toBe(-STORM.pushPxPerSec);
    expect(at(blowAt, false).hero.vx).toBe(0);
  });

  it("adds to the hero's own walk without building up, and leaves enemies alone", () => {
    const battle = at(blowAt);
    battle.spawn("grunt", { x: battle.hero.x + 200, y: battle.hero.y });
    const right = { ...idle, move: { x: 1, y: 0 } };
    battle.step(DT, right);
    battle.step(DT, right);
    expect(battle.hero.vx).toBe(hero.speed + STORM.pushPxPerSec);
    expect(battle.enemies[0]!.vx).toBeLessThan(0);
    expect(Math.abs(battle.enemies[0]!.vx)).toBeLessThanOrEqual(BALANCE.enemies.grunt.speed);
  });

  /** Stands on open ground for a whole gust, with a column of quicksand `tiles` columns away along x. */
  const gustTowards = (dir: 1 | -1, frameMs: number): { battle: Battle; sand: number } => {
    const start = Math.floor(OPEN.start.x / 16);
    const sand = start + dir * 2;
    const zones = [{ kind: "quicksand" as const, x: sand, y: 0, w: 1, h: 9 }];
    const battle = new Battle(OPEN, hero, BALANCE, 0, 1, { ambient: null, relief: [], storm: true, zones });
    battle.step((dir === 1 ? 0 : STORM.everyMs) + STORM.everyMs - STORM.blowMs, idle);
    for (let t = 0; t < STORM.blowMs; t += frameMs) {
      battle.hero.x += (battle.hero.vx * frameMs) / 1000;
      battle.step(frameMs, idle);
    }
    return { battle, sand };
  };

  it.each([
    [1, DT],
    [-1, DT],
    [1, MAX_FRAME_MS],
  ] as const)("never carries the hero into quicksand (blowing %i, %d ms frames)", (dir, frameMs) => {
    const { battle, sand } = gustTowards(dir, frameMs);
    const edge = (dir === 1 ? sand : sand + 1) * 16;
    // Carried all the way to the edge, and not a step further.
    expect(Math.abs(edge - battle.hero.x)).toBeLessThanOrEqual(STORM.holdPx);
    expect((edge - battle.hero.x) * dir).toBeGreaterThan(0);
    expect(battle.status.sink).toBe(0);
  });

  it("does not drag a hero who is already in quicksand", () => {
    const zones = [{ kind: "quicksand" as const, x: 0, y: 0, w: 30, h: 9 }];
    const battle = new Battle(OPEN, hero, BALANCE, 0, 1, { ambient: null, relief: [], storm: true, zones });
    battle.step(blowAt, idle);
    expect(battle.hero.vx).toBe(0);
  });

  it("does not make a hero who stands still look like he walks", () => {
    const battle = at(blowAt);
    for (let i = 0; i < 5; i++) {
      battle.hero.x += (battle.hero.vx * DT) / 1000;
      battle.step(DT, idle);
    }
    expect(battle.walking(battle.hero)).toBe(false);
  });

  it("waits out a hit stop, and its clock is calm again once the fight ends", () => {
    const battle = at(blowAt);
    battle.spawn("grunt", { x: battle.hero.x + 20, y: battle.hero.y });
    battle.step(DT, { ...idle, attack: true });
    expect(battle.hitStopped).toBe(true);
    const clock = battle.status.clockMs;
    battle.step(DT, idle);
    expect(battle.status.clockMs).toBe(clock);
    battle.finish();
    expect(battle.status.clockMs).toBe(0);
  });
});
