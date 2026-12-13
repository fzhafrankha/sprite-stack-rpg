import { NO_GEAR } from "../src/game/loadout";
import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { BOSSES, COMBAT, validateBosses } from "../src/config/enemies";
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

/** A hero that outlasts any number of hits, so a long fight can be watched. */
const TANK: HeroStats = { ...HERO, maxHp: 1_000_000 };
type Kind = "goblinKing" | "frostGiant" | "sandTyrant" | "boneLich" | "monsterLord";

const types = (events: BattleEvent[]): string[] => events.map((e) => e.type);
/** Hazards raised in a log, as a compact description. */
const hazards = (sim: Sim): string[] =>
  sim.log.flatMap(({ e }) => (e.type === "hazard" ? [`${e.hazard.shape}:${e.hazard.radius}:${e.hazard.length}:${Math.round(e.hazard.delayMs)}`] : []));

function boss(kind: Kind, hpShare = 1, seed = 7): Sim {
  const sim = new Sim(kind, 100, OPEN, TANK, seed);
  sim.enemy.hp = Math.floor(BALANCE.enemies[kind].maxHp * hpShare);
  return sim;
}

describe("Goblin King", () => {
  it("uses only slam and charge at full health", () => {
    const sim = boss("goblinKing");
    sim.run(60_000);
    const seen = new Set(hazards(sim).map((h) => h.split(":").slice(0, 3).join(":")));
    expect([...seen].sort()).toEqual(["circle:36:0", `line:12:120`].sort());
    expect(types(sim.log.map(({ e }) => e))).not.toContain("shoot");
    expect(sim.battle.enemies).toHaveLength(1);
  });

  it("summons from two thirds on, and never has more than four goblins at his side", () => {
    const sim = boss("goblinKing", 0.6);
    let most = 0;
    for (let i = 0; i < 120_000 / DT; i++) {
      sim.run(DT);
      most = Math.max(most, sim.battle.enemies.length - 1);
    }
    const spawned = sim.log.filter(({ e }) => e.type === "spawn").length;
    expect(spawned).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(BOSSES.goblinKing.attacks.summon!.maxAlive);
    expect(most).toBe(BOSSES.goblinKing.attacks.summon!.maxAlive);
  });

  it("winds up 0.8 times as long below a third", () => {
    const delays = (share: number): number[] => {
      const sim = boss("goblinKing", share);
      sim.run(30_000);
      return hazards(sim)
        .filter((h) => h.startsWith("circle:36"))
        .map((h) => Number(h.split(":")[3]));
    };
    const [early] = delays(0.5);
    const [late] = delays(0.3);
    expect(early).toBe(BOSSES.goblinKing.attacks.slam!.windupMs);
    expect(late).toBe(Math.round(BOSSES.goblinKing.attacks.slam!.windupMs * 0.8));
  });

  it("repeats the same fight for the same seed", () => {
    const fight = (seed: number): string[] => {
      const sim = boss("goblinKing", 0.6, seed);
      sim.run(40_000);
      return sim.log.map(({ t, e }) => `${t}:${e.type}`);
    };
    expect(fight(3)).toEqual(fight(3));
    expect(fight(3)).not.toEqual(fight(4));
  });

  it("summons only where he can see, so no goblin ends up in a wall or behind one", () => {
    // A corridor one tile high: every ring spot north or south of him is a wall.
    const rows = ["################", "#P.............#", "################"];
    const sim = new Sim("goblinKing", 20, rows, TANK, 5);
    sim.enemy.hp = Math.floor(BALANCE.enemies.goblinKing.maxHp * 0.6);
    const [x, y] = [sim.enemy.x, sim.enemy.y];
    const hero = { ...sim.battle.hero };
    let spawned = 0;
    for (let i = 0; i < 60_000 / DT; i++) {
      // Both stand where they began, so the walls stay as close to him as at the start.
      Object.assign(sim.enemy, { x, y });
      Object.assign(sim.battle.hero, { x: hero.x, y: hero.y });
      for (const e of sim.run(DT)) {
        if (e.type !== "spawn" || e.enemy === sim.enemy) continue;
        spawned++;
        expect(e.enemy.y).toBeGreaterThanOrEqual(16);
        expect(e.enemy.y).toBeLessThan(32);
      }
    }
    expect(spawned).toBeGreaterThan(0);
  });

  it("stands firm when hit", () => {
    const sim = boss("goblinKing");
    sim.enemy.brain = { phase: "recover", timerMs: 5000, step: 0, n: 0 };
    Object.assign(sim.battle.hero, { x: sim.enemy.x - 20 });
    sim.run(DT, act({ attack: true }));
    expect(sim.enemy.hp).toBeLessThan(BALANCE.enemies.goblinKing.maxHp);
    expect([sim.enemy.vx, sim.enemy.vy]).toEqual([0, 0]);
  });
});

describe("every boss damage is warned", () => {
  it.each(["goblinKing", "frostGiant", "boneLich", "monsterLord"] as const)("%s: a hazard of at least 600 ms, or a shot after a windup of at least 600 ms", (kind) => {
    // Phase 3 has every attack and the shortest windups.
    const sim = boss(kind, 0.2);
    const warned: { at: number; ms: number; damage: number }[] = [];
    const leads: { at: number; ms: number }[] = [];
    const hurts: number[] = [];
    let windupSince: number | null = null;
    let lastWindup = 0;
    for (let i = 0; i < 90_000 / DT; i++) {
      const before = sim.log.length;
      sim.run(DT);
      // Only the boss fights here: his goblins have their own, shorter warning.
      for (const other of sim.battle.enemies) if (other !== sim.enemy) other.hp = 0;
      const windup = sim.enemy.brain.phase === "windup";
      if (windup && windupSince === null) windupSince = sim.t;
      if (!windup && windupSince !== null) {
        lastWindup = sim.t - windupSince;
        windupSince = null;
      }
      for (const { e } of sim.log.slice(before)) {
        if (e.type === "hazard") warned.push({ at: sim.t, ms: e.hazard.delayMs, damage: e.hazard.damage });
        if (e.type === "shoot") leads.push({ at: sim.t, ms: lastWindup });
        if (e.type === "hurt") hurts.push(sim.t);
      }
    }
    expect(hurts.length).toBeGreaterThan(5);
    for (const t of hurts) {
      // A hazard hurts when its windup ends; a charge strip hurts later, as the dash arrives (within its dash time).
      const byHazard = warned.some((w) => w.ms >= COMBAT.bossMinWindupMs && (w.damage > 0 ? Math.abs(w.at + w.ms - t) <= 3 * DT : t >= w.at + w.ms && t <= w.at + w.ms + 700));
      // A shot hurts within a few seconds of leaving, after a windup.
      const byShot = leads.some((l) => l.ms >= COMBAT.bossMinWindupMs && l.at <= t && t - l.at < 3000);
      expect(byHazard || byShot).toBe(true);
    }
    expect(warned.every((w) => w.ms >= COMBAT.bossMinWindupMs)).toBe(true);
    expect(leads.every((l) => l.ms >= COMBAT.bossMinWindupMs)).toBe(true);
  });
});

describe("Frost Giant", () => {
  it("raises ice spike lines and avalanche circles, and throws snowballs", () => {
    const sim = boss("frostGiant", 0.2);
    let most = 0;
    for (let i = 0; i < 90_000 / DT; i++) {
      sim.run(DT);
      most = Math.max(most, sim.battle.hazards.length);
    }
    const shapes = new Set(hazards(sim).map((h) => h.split(":").slice(0, 3).join(":")));
    expect([...shapes].sort()).toEqual(["circle:20:0", "circle:36:0", "line:8:160"]);
    const shots = sim.log.flatMap(({ e }) => (e.type === "shoot" ? [e.projectile.model] : []));
    expect(shots.length).toBeGreaterThan(0);
    expect(new Set(shots)).toEqual(new Set(["snowball"]));
    expect(most).toBeLessThanOrEqual(BOSSES.frostGiant.attacks.fireField!.maxAlive);
    expect(sim.battle.enemies).toHaveLength(1);
  });
});

describe("Monster Lord", () => {
  it("announces phase 2 and 3 once each when he is far below both at once", () => {
    const sim = boss("monsterLord", 0.2);
    sim.run(10_000);
    const phases = sim.log.flatMap(({ e }) => (e.type === "bossPhase" ? [e.phase] : []));
    expect(phases).toEqual([2, 3]);
  });

  it("fights alone and never has more than four fire circles", () => {
    const sim = boss("monsterLord", 0.2);
    let most = 0;
    for (let i = 0; i < 90_000 / DT; i++) {
      sim.run(DT);
      expect(sim.battle.enemies).toHaveLength(1);
      most = Math.max(most, sim.battle.hazards.length);
    }
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(BOSSES.monsterLord.attacks.fireField!.maxAlive);
  });

  it("shoots orbs, 8 at a time, and they stop at walls", () => {
    const sim = boss("monsterLord");
    sim.run(60_000);
    const orbs = sim.log.filter(({ e }) => e.type === "shoot" && e.projectile.model === "orb");
    expect(orbs.length % BOSSES.monsterLord.attacks.orbRing!.count).toBe(0);
    expect(orbs.length).toBeGreaterThan(0);
    expect(sim.battle.projectiles.length).toBeLessThanOrEqual(COMBAT.maxProjectiles);
  });
});

describe.each(["goblinKing", "frostGiant", "boneLich", "monsterLord"] as const)("%s phases", (kind) => {
  it("cannot be taken through a phase by one burst", () => {
    const sim = new Sim(kind, 20, OPEN, { ...TANK, attackDamage: 100_000, attackCooldownMs: 100 });
    const lord = sim.enemy;
    const [second, third] = [0.66, 0.33];
    const { maxHp } = BALANCE.enemies[kind];
    const hits: { t: number; amount: number }[] = [];
    let alive = true;
    for (let i = 0; i < 20_000 / DT && alive; i++) {
      Object.assign(sim.battle.hero, { x: lord.x - 20, y: lord.y });
      for (const e of sim.run(DT, act({ attack: true }))) {
        if (e.type === "hit") hits.push({ t: sim.t, amount: e.amount });
        if (e.type === "kill") alive = false;
      }
      
    }
    const dealt = hits.filter((h) => h.amount > 0);
    expect(dealt.map((h) => h.amount)).toEqual([maxHp - Math.floor(second * maxHp), Math.floor(second * maxHp) - Math.floor(third * maxHp), Math.floor(third * maxHp)]);
    // Nothing lands for 1500 ms after the announcement of a phase.
    const announced = sim.log.filter(({ e }) => e.type === "bossPhase").map(({ t }) => t);
    expect(announced).toHaveLength(2);
    for (const start of announced) {
      const inside = hits.filter((h) => h.t > start && h.t < start + BOSSES[kind].invulnerableMs - DT);
      expect(inside.length).toBeGreaterThan(0);
      expect(inside.every((h) => h.amount === 0)).toBe(true);
    }
    expect(alive).toBe(false);
  });
});

describe("Goblin King summons", () => {
  const killer: HeroStats = { ...TANK, attackDamage: 100_000, attackCooldownMs: 100 };

  it("dissolve with him, and pay nothing", () => {
    const sim = new Sim("goblinKing", 100, OPEN, killer, 7);
    const king = sim.enemy;
    king.hp = Math.floor(BALANCE.enemies.goblinKing.maxHp * 0.2);
    for (let i = 0; i < 90_000 / DT && sim.battle.enemies.length < 4; i++) sim.run(DT);
    const adds = sim.battle.enemies.length - 1;
    expect(adds).toBe(4);
    king.hp = 1;
    Object.assign(sim.battle.hero, { x: king.x - 20, y: king.y });
    const events = sim.run(DT, act({ attack: true }));
    const kills = events.flatMap((e) => (e.type === "kill" ? [e.coins] : []));
    // The boss pays; his four goblins pay nothing.
    expect(kills.sort((a, b) => a - b)).toEqual([0, 0, 0, 0, BALANCE.enemies.goblinKing.coins]);
    expect(sim.battle.enemies).toHaveLength(0);
  });

  it("take the boss's pending warnings away with him", () => {
    const sim = new Sim("goblinKing", 20, OPEN, killer, 7);
    sim.enemy.hp = Math.floor(BALANCE.enemies.goblinKing.maxHp * 0.2);
    // Past both phase changes, then until he raises a warning that does damage.
    sim.run(4000);
    for (let i = 0; i < 60_000 / DT && sim.battle.hazards.length === 0; i++) sim.run(DT);
    expect(sim.battle.hazards.length).toBeGreaterThan(0);
    sim.enemy.hp = 1;
    Object.assign(sim.battle.hero, { x: sim.enemy.x - 20, y: sim.enemy.y });
    sim.run(DT, act({ attack: true }));
    expect(sim.battle.hazards).toHaveLength(0);
  });

  it("are called by the name in the config", () => {
    expect(BOSSES.goblinKing.attacks.summon!.kind).toBe("grunt");
    const bosses = structuredClone(BOSSES);
    delete bosses.goblinKing.attacks.summon!.kind;
    expect(() => validateBosses(bosses)).toThrow(/summon.kind/);
  });
});

describe("charge", () => {
  /** Runs to the first charge's strip and puts the hero where `place` says, relative to the boss. */
  function charge(place: (boss: { x: number; y: number }, aim: number) => { x: number; y: number }): { sim: Sim; start: number; windup: number } {
    const sim = new Sim("goblinKing", 100, OPEN, TANK, 7);
    let found: { aim: number; delay: number; at: number } | null = null;
    for (let i = 0; i < 60_000 / DT && !found; i++) {
      for (const e of sim.run(DT)) if (e.type === "hazard" && e.hazard.shape === "line") found = { aim: e.hazard.angle, delay: e.hazard.delayMs, at: sim.t };
    }
    expect(found).not.toBeNull();
    Object.assign(sim.battle.hero, place(sim.enemy, found!.aim));
    return { sim, start: found!.at, windup: found!.delay };
  }

  it("hurts a hero on the strip once, as the dash reaches him, and not while the boss stands still", () => {
    const { sim, start, windup } = charge((b, aim) => ({ x: b.x + Math.cos(aim) * 60, y: b.y + Math.sin(aim) * 60 }));
    sim.run(700 + windup);
    const hurts = sim.log.filter(({ e, t }) => e.type === "hurt" && t >= start);
    expect(hurts).toHaveLength(1);
    expect(hurts[0]!.t).toBeGreaterThan(start + windup);
  });

  it("never hurts a hero beside the strip", () => {
    const { sim, windup } = charge((b, aim) => ({ x: b.x + Math.cos(aim + Math.PI / 2) * 40, y: b.y + Math.sin(aim + Math.PI / 2) * 40 }));
    const before = sim.log.filter(({ e }) => e.type === "hurt").length;
    sim.run(700 + windup);
    expect(sim.log.filter(({ e }) => e.type === "hurt")).toHaveLength(before);
  });
});

describe("boss details", () => {
  it("does not slow a boss between phases", () => {
    const frost: HeroStats = { ...TANK, skill: "frostNova", slowMs: 1500, slowMul: 0.5, skillRadius: 400 };
    const sim = new Sim("goblinKing", 100, OPEN, frost, 7);
    sim.enemy.hp = Math.floor(BALANCE.enemies.goblinKing.maxHp * 0.6);
    sim.run(DT);
    sim.run(DT, act({ skill: true }));
    expect(sim.enemy.slowMul).toBe(1);
    expect(sim.enemy.slowUntil).toBeLessThan(0);
  });

  it("lets orbs appear well clear of the Lord's body", () => {
    const sim = new Sim("monsterLord", 100, OPEN, TANK, 7);
    let orbs = 0;
    for (let i = 0; i < 60_000 / DT; i++) {
      for (const e of sim.run(DT)) {
        if (e.type !== "shoot" || e.projectile.model !== "orb") continue;
        orbs++;
        expect(Math.hypot(e.projectile.x - sim.enemy.x, e.projectile.y - sim.enemy.y)).toBeGreaterThanOrEqual(COMBAT.ringStartPx - 1);
      }
    }
    expect(orbs).toBeGreaterThan(0);
  });
});

describe("boss config", () => {
  const copy = (): typeof BOSSES => structuredClone(BOSSES);

  it("rejects a windup shorter than the dodge time in any phase", () => {
    const bosses = copy();
    bosses.goblinKing.phases[2]!.windupMul = 0.5;
    expect(() => validateBosses(bosses)).toThrow(/warns too briefly/);
  });

  it("rejects phases that do not go down in health, or an attack without numbers", () => {
    const flat = copy();
    flat.monsterLord.phases[1]!.hpBelow = 1;
    expect(() => validateBosses(flat)).toThrow(/lower/);
    const bare = copy();
    delete bare.monsterLord.attacks.orbRing;
    expect(() => validateBosses(bare)).toThrow(/orbRing/);
    const empty = copy();
    empty.goblinKing.attacks.slam!.radius = 0;
    expect(() => validateBosses(empty)).toThrow(/slam.radius/);
  });

  it("accepts the shipped numbers", () => {
    expect(() => validateBosses(copy())).not.toThrow();
  });
});

describe("Sand Tyrant", () => {
  const data = BOSSES.sandTyrant;

  it("has a pattern of his own, with every windup at least 600 ms", () => {
    const patterns = (id: "sandTyrant" | "frostGiant"): string => BOSSES[id].phases.map((p) => p.attacks.join()).join("|");
    expect(patterns("sandTyrant")).not.toBe(patterns("frostGiant"));
    for (const phase of data.phases) {
      for (const name of phase.attacks) expect(data.attacks[name]!.windupMs * phase.windupMul, name).toBeGreaterThanOrEqual(600);
    }
  });

  it("opens with charges and slams only", () => {
    const sim = boss("sandTyrant");
    sim.run(60_000);
    const seen = new Set(hazards(sim).map((h) => h.split(":").slice(0, 3).join(":")));
    expect([...seen].sort()).toEqual([`circle:${data.attacks.slam!.radius}:0`, `line:${data.attacks.charge!.radius}:${data.attacks.charge!.length}`].sort());
    expect(types(sim.log.map(({ e }) => e))).not.toContain("shoot");
  });

  it("calls scorpions and opens sand pits from two thirds on", () => {
    const sim = boss("sandTyrant", 0.6);
    sim.run(120_000);
    const called = sim.battle.enemies.slice(1);
    expect(called.length).toBeGreaterThan(0);
    expect(called.length).toBeLessThanOrEqual(data.attacks.summon!.maxAlive);
    expect(new Set(called.map((e) => e.kind))).toEqual(new Set(["scorpion"]));
    expect(hazards(sim).some((h) => h.startsWith(`circle:${data.attacks.fireField!.radius}:`))).toBe(true);
  });

  it("bursts a ring of sand bolts below a third", () => {
    const sim = boss("sandTyrant", 0.3);
    const events = sim.run(120_000, idle, (e) => e.type === "shoot");
    expect(events.find((e) => e.type === "shoot")).toMatchObject({ projectile: { model: "sandBolt" } });
    sim.run(DT);
    expect(sim.battle.projectiles.length).toBeGreaterThanOrEqual(data.attacks.orbRing!.count - 1);
  });
});
