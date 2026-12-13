import { NO_GEAR } from "../src/game/loadout";
import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { COMBAT } from "../src/config/enemies";
import { HIT } from "../src/config/hit";
import { Battle, type BattleEvent, type Enemy, type Intent } from "../src/game/battle";
import type { EnemyId, HeroStats } from "../src/types/shared";
import { gridOf } from "./helpers/grid";

/** A hero written out, so these tests do not depend on the shop. */
const HERO: HeroStats = {
  id: "knight",
  maxHp: 1000,
  speed: 90,
  attackRange: 28,
  attackCooldownMs: 400,
  dashSpeed: 260,
  dashMs: 160,
  dashCooldownMs: 900,
  skill: "spinSlash",
  model: "knight",
  attackDamage: 20,
  swordModel: "sword",
  skillDamage: 35,
  skillRadius: 48,
  skillCooldownMs: 5000,
  slowMs: 0,
  slowMul: 1,
  damageTakenMul: 1,
  ...NO_GEAR,
};
const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const act = (over: Partial<Intent>): Intent => ({ ...idle, ...over });
const DT = 16;

const OPEN = [
  "##############################",
  ...Array.from({ length: 13 }, (_, i) => (i === 6 ? "#..............P.............#" : "#............................#")),
  "##############################",
];

/** A fight on open ground; the enemy stands dx from the hero. Bodies move by their velocity, as physics would. */
class Sim {
  readonly battle: Battle;
  readonly enemy: Enemy;
  /** Battle time in ms, not counting hit stops. */
  t = 0;
  readonly log: { t: number; e: BattleEvent }[] = [];

  constructor(kind: EnemyId, dx: number, rows: readonly string[] = OPEN, hero: HeroStats = HERO, seed = 7) {
    const grid = gridOf(rows);
    this.battle = new Battle(grid, hero, BALANCE, 0, seed);
    this.enemy = this.battle.spawn(kind, { x: this.battle.hero.x + dx, y: this.battle.hero.y });
    this.run(DT);
  }

  run(ms: number, intent: Intent = idle, stop?: (e: BattleEvent) => boolean): BattleEvent[] {
    const out: BattleEvent[] = [];
    for (let spent = 0; spent < ms; spent += DT) {
      const stopped = this.battle.hitStopped;
      const events = this.battle.step(DT, intent);
      if (!stopped) this.t += DT;
      for (const e of events) this.log.push({ t: this.t, e });
      out.push(...events);
      if (!this.battle.hitStopped) {
        for (const unit of [this.battle.hero, ...this.battle.enemies]) {
          unit.x += (unit.vx * DT) / 1000;
          unit.y += (unit.vy * DT) / 1000;
        }
      }
      if (stop && events.some(stop)) break;
    }
    return out;
  }

  /** Dot of the enemy's velocity with the direction to the hero: negative means walking away. */
  closing(): number {
    const { hero } = this.battle;
    const { enemy } = this;
    const d = Math.hypot(hero.x - enemy.x, hero.y - enemy.y) || 1;
    return (enemy.vx * (hero.x - enemy.x) + enemy.vy * (hero.y - enemy.y)) / d;
  }
}

const first = (log: Sim["log"], type: BattleEvent["type"]): { t: number; e: BattleEvent } | undefined =>
  log.find(({ e }) => e.type === type);

describe("slinger", () => {
  it("backs away from a hero that is too close", () => {
    const sim = new Sim("slinger", 30);
    sim.run(DT);
    expect(sim.closing()).toBeLessThan(0);
  });

  it("walks towards a hero out of range", () => {
    const sim = new Sim("slinger", 200);
    sim.run(DT);
    expect(sim.closing()).toBeGreaterThan(0);
  });

  it("throws one stone at projectileSpeed once its windup is over, and the stone hurts a hero standing still", () => {
    const def = BALANCE.enemies.slinger;
    const sim = new Sim("slinger", 90);
    sim.run(def.windupMs + 200);
    const shot = first(sim.log, "shoot");
    expect(shot).toBeDefined();
    const { projectile } = shot!.e as Extract<BattleEvent, { type: "shoot" }>;
    expect(Math.hypot(projectile.vx, projectile.vy)).toBeCloseTo(def.projectileSpeed);
    expect(shot!.t).toBeGreaterThanOrEqual(def.windupMs);
    sim.run(1500);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp - def.damage);
  });

  it("does not hurt a hero who stepped 16 px sideways after the throw", () => {
    const sim = new Sim("slinger", 90);
    sim.run(2000, idle, (e) => e.type === "shoot");
    sim.battle.hero.y += 16;
    sim.run(1500);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp);
  });

  it("does not hurt a dashing hero", () => {
    const sim = new Sim("slinger", 90);
    sim.run(2000, idle, (e) => e.type === "shoot");
    // The stone needs about 700 ms; the dash covers the moment it arrives.
    sim.run(500);
    sim.run(200, act({ dash: true, move: { x: 0, y: 1 } }));
    sim.run(1000);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp);
  });

  it("stops a stone at a wall with an impact and no damage", () => {
    const rows = ["################", "#P....#........#", "################"];
    const sim = new Sim("slinger", 144, rows);
    // The slinger would not start a throw without a clear line; force the windup to test the stone.
    sim.enemy.brain = { phase: "windup", timerMs: 20, step: 0, n: 0 };
    const events = sim.run(2500);
    expect(events.map((e) => e.type)).toContain("shoot");
    expect(events.map((e) => e.type)).toContain("impact");
    expect(events.map((e) => e.type)).not.toContain("hurt");
    expect(sim.battle.projectiles).toHaveLength(0);
  });

  it("does not start a throw through a wall", () => {
    const rows = ["################", "#P....#........#", "################"];
    const sim = new Sim("slinger", 144, rows);
    expect(sim.run(1500).map((e) => e.type)).not.toContain("shoot");
  });

  it("never has more than maxProjectiles stones in the air", () => {
    const sim = new Sim("slinger", 90);
    for (let i = 0; i < 30; i++) sim.battle.spawn("slinger", { x: sim.battle.hero.x + 90, y: sim.battle.hero.y });
    for (let i = 0; i < 400; i++) {
      sim.run(DT);
      expect(sim.battle.projectiles.length).toBeLessThanOrEqual(COMBAT.maxProjectiles);
    }
  });
});

describe("brute", () => {
  const def = BALANCE.enemies.brute;

  it("warns with a circle of aoeRadius at least 800 ms before it hurts a hero inside it", () => {
    const sim = new Sim("brute", 20);
    sim.run(def.windupMs + 200);
    const warning = first(sim.log, "hazard");
    const hurt = first(sim.log, "hurt");
    expect(warning!.e).toMatchObject({ hazard: { shape: "circle", radius: def.aoeRadius, delayMs: def.windupMs } });
    expect(hurt!.t - warning!.t).toBeGreaterThanOrEqual(800 - DT);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp - def.damage);
  });

  it("misses a hero who left the circle in time", () => {
    const sim = new Sim("brute", 20);
    sim.run(DT);
    sim.battle.hero.x -= def.aoeRadius + 6;
    sim.run(def.windupMs + 400);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp);
  });

  it("misses a dashing hero", () => {
    const sim = new Sim("brute", 20);
    sim.run(def.windupMs - 100);
    sim.run(160, act({ dash: true }));
    expect(sim.battle.hero.hp).toBe(HERO.maxHp);
  });

  it("is pushed knockbackMul of the usual distance", () => {
    const push = (kind: EnemyId): number => {
      const sim = new Sim(kind, 20);
      // Keep it from acting on its own while it is pushed.
      sim.enemy.brain = { phase: "recover", timerMs: 5000, step: 0, n: 0 };
      const from = sim.enemy.x;
      sim.run(DT, act({ attack: true }));
      sim.run(HIT.knockbackMs + 3 * DT);
      return Math.abs(sim.enemy.x - from);
    };
    const grunt = push("grunt");
    // Sampled at 16 ms, so the pushes are a little short of their exact distance.
    expect(Math.abs(grunt - HIT.knockbackPx)).toBeLessThan(1.5);
    expect(push("brute") / grunt).toBeCloseTo(def.knockbackMul, 2);
  });
});

describe("threat limits and armor", () => {
  it("never has more than maxHazards warned areas at once", () => {
    const sim = new Sim("brute", 20);
    for (let i = 0; i < 20; i++) sim.battle.spawn("brute", { x: sim.battle.hero.x + 20, y: sim.battle.hero.y + i });
    let most = 0;
    for (let i = 0; i < 100; i++) {
      sim.run(DT);
      most = Math.max(most, sim.battle.hazards.length);
    }
    expect(most).toBe(COMBAT.maxHazards);
  });

  it("scales what a hazard does by the hero's damageTakenMul and holds the game for the hit stop", () => {
    const def = BALANCE.enemies.brute;
    const sim = new Sim("brute", 20, OPEN, { ...HERO, damageTakenMul: 0.5 });
    sim.run(def.windupMs + 100, idle, (e) => e.type === "hurt");
    expect(sim.battle.hero.hp).toBe(HERO.maxHp - Math.round(def.damage * 0.5));
    expect(sim.battle.hitStopped).toBe(true);
  });

  it("clears every stone and warning when the fight ends", () => {
    const sim = new Sim("brute", 20);
    sim.run(100);
    expect(sim.battle.hazards.length).toBeGreaterThan(0);
    sim.battle.finish();
    sim.run(DT);
    expect(sim.battle.hazards).toHaveLength(0);
  });
});

describe("runner", () => {
  const def = BALANCE.enemies.runner;

  it("runs at least 1.6 times as fast as a grunt", () => {
    const speed = (kind: EnemyId): number => {
      const sim = new Sim(kind, 200);
      sim.run(DT);
      return Math.hypot(sim.enemy.vx, sim.enemy.vy);
    };
    expect(speed("runner")).toBeGreaterThanOrEqual(1.6 * speed("grunt"));
  });

  it("crouches for its whole windup, then lunges, hurts and runs back", () => {
    const sim = new Sim("runner", 30);
    sim.run(2000, idle, (e) => e.type === "hurt");
    const hurt = first(sim.log, "hurt");
    expect(hurt).toBeDefined();
    expect(hurt!.t).toBeGreaterThanOrEqual(def.windupMs);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp - def.damage);
    sim.run(HIT.stopMs + 3 * DT);
    expect(sim.closing()).toBeLessThan(0);
  });

  // From touching distance out to the farthest it starts a lunge from: reach plus the length of the dash.
  it.each([20, 30, 40, 44, 46, 47, 48])("hits a hero standing %i px away exactly once per lunge", (dx) => {
    const sim = new Sim("runner", dx);
    const events = sim.run(def.windupMs + COMBAT.lungeMs + 300);
    expect(events.filter((e) => e.type === "hurt")).toHaveLength(1);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp - def.damage);
  });

  it("misses a hero who steps aside once the dash is under way", () => {
    const sim = new Sim("runner", 46);
    for (let i = 0; i < 100 && sim.enemy.brain.phase !== "lunge"; i++) sim.run(DT);
    expect(sim.enemy.brain.phase).toBe("lunge");
    sim.battle.hero.y += 30;
    sim.run(COMBAT.lungeMs + 200);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp);
  });

  it("misses a hero who walks away during the windup", () => {
    const sim = new Sim("runner", 30);
    sim.run(DT);
    sim.run(def.windupMs, act({ move: { x: -1, y: 0 } }));
    sim.run(800);
    expect(sim.battle.hero.hp).toBe(HERO.maxHp);
  });
});

describe("walls", () => {
  it("keeps a brute's slam from hurting a hero on the other side of a wall", () => {
    const rows = ["##########", "#.P.#....#", "##########"];
    // Built far off, so nothing starts before both stand where this test wants them.
    const sim = new Sim("brute", 200, rows);
    Object.assign(sim.battle.hero, { x: 62, y: 24 });
    Object.assign(sim.enemy, { x: 82, y: 24 });
    const events = sim.run(BALANCE.enemies.brute.windupMs + 300);
    expect(events.map((e) => e.type)).toContain("hazard");
    expect(sim.battle.hero.hp).toBe(HERO.maxHp);
  });

  it("keeps a runner from crouching with a wall between, and sends it round", () => {
    const rows = ["##########", "#...#....#", "#.P.#....#", "#........#", "##########"];
    const sim = new Sim("runner", 200, rows);
    Object.assign(sim.battle.hero, { x: 56, y: 40 });
    Object.assign(sim.enemy, { x: 88, y: 40 });
    sim.run(DT);
    expect(sim.enemy.vy).toBeGreaterThan(0);
    const phases = new Set<string>();
    for (let i = 0; i < 12; i++) {
      sim.run(DT);
      phases.add(sim.enemy.brain.phase);
    }
    expect(phases).toEqual(new Set(["chase"]));
  });
});

describe("Frost Nova", () => {
  it("halves the ground enemies cover while the slow lasts", () => {
    const frost = { ...HERO, skill: "frostNova" as const, skillRadius: 400 };
    const walked = (slowMul: number): number => {
      const sim = new Sim("grunt", 300, OPEN, { ...frost, slowMs: 1500, slowMul });
      sim.run(DT, act({ skill: true }));
      // Let the hit stop and the knockback pass, then watch the walk.
      sim.run(HIT.stopMs + HIT.knockbackMs + 3 * DT);
      const from = sim.enemy.x;
      sim.run(800);
      return from - sim.enemy.x;
    };
    expect(walked(0.5) / walked(1)).toBeCloseTo(0.5, 1);
  });
});

describe("slow", () => {
  it("halves the ground an enemy covers while it lasts", () => {
    const walked = (slowed: boolean): number => {
      const sim = new Sim("grunt", 400);
      if (slowed) Object.assign(sim.enemy, { slowUntil: 1000, slowMul: 0.5 });
      const from = sim.enemy.x;
      sim.run(800);
      return from - sim.enemy.x;
    };
    expect(walked(true) / walked(false)).toBeCloseTo(0.5, 1);
  });
});

describe("desert minions", () => {
  const hurts = (e: BattleEvent): boolean => e.type === "hurt";
  const statuses = (sim: Sim): string[] => sim.battle.statusViews().map((v) => v.id);

  it("sand raider strikes in melee and leaves nothing behind", () => {
    const sim = new Sim("sandRaider", 16);
    expect(sim.run(3000, idle, hurts).some(hurts)).toBe(true);
    expect(statuses(sim)).toEqual([]);
  });

  it("scorpion lunges and poisons what it stings", () => {
    const sim = new Sim("scorpion", 30);
    expect(sim.run(3000, idle, hurts).some(hurts)).toBe(true);
    expect(statuses(sim)).toEqual(["poison"]);
  });

  it("dust mage throws a bolt of sand that slows", () => {
    const sim = new Sim("dustMage", 90);
    const events = sim.run(4000, idle, hurts);
    expect(events.find((e) => e.type === "shoot")).toMatchObject({ projectile: { model: "sandBolt" } });
    expect(statuses(sim)).toEqual(["slow"]);
  });

  it("mummy warns with a wide circle before it hits", () => {
    const sim = new Sim("mummy", 20);
    const events = sim.run(3000, idle, hurts);
    const warned = sim.log.map(({ e }) => e).find((e) => e.type === "hazard");
    expect(warned).toMatchObject({ hazard: { shape: "circle", radius: BALANCE.enemies.mummy.aoeRadius } });
    expect(BALANCE.enemies.mummy.windupMs).toBeGreaterThanOrEqual(600);
    expect(events.some(hurts)).toBe(true);
  });
});
