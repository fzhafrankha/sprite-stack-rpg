import { FEEL } from "../config/feel";
import { HIT } from "../config/hit";
import type { ModelName } from "../stack/models";
import type { Balance, EnemyDef, EnemyId, HeroStats, SkillId, Vec } from "../types/shared";
import { applyDamage, Cooldown, nearestTarget, usePotion } from "./combat";
import { BRAINS } from "./enemies";
import type { BrainState, BrainOut } from "./enemies/types";
import { steer, type Grid } from "./path";
import { castSkill } from "./skills";

export interface Intent {
  move: Vec;
  attack: boolean;
  skill: boolean;
  dash: boolean;
  potion: boolean;
}

export type Phase = "playing" | "won" | "dead";

/** Positions are written by whoever moves the bodies; velocities are read back from here. */
export interface Unit extends Vec {
  hp: number;
  vx: number;
  vy: number;
  /** Radians, 0 = right. */
  facing: number;
  /** Battle time of the latest hit taken; drives knockback and the white chunk. */
  hitAt: number;
  /** Unit direction of the latest knockback. */
  knock: Vec;
  /** Health at the top of the white chunk; only meaningful for chunkMs after hitAt. */
  chunkHp: number;
  /** Ground covered by the unit's own movement; drives the walk animation. */
  walked: number;
  /** Battle time of the latest such movement. */
  movedAt: number;
  /** Position at the previous step. */
  from: Vec;
}

export interface Hero extends Unit {
  potions: number;
}

export interface Enemy extends Unit {
  id: number;
  kind: EnemyId;
  brain: BrainState;
  /** Until this battle time the enemy moves at slowMul of its speed. */
  slowUntil: number;
  slowMul: number;
}

/** A thrown or fired shot in flight. */
export interface Projectile extends Vec {
  id: number;
  vx: number;
  vy: number;
  damage: number;
  model: ModelName;
}

/** A warned area: damage lands when leftMs reaches 0, on a hero inside it. */
export interface Hazard extends NonNullable<BrainOut["hazard"]> {
  id: number;
  leftMs: number;
}

export type BattleEvent =
  | { type: "spawn"; enemy: Enemy }
  | { type: "swing"; aim: number }
  | { type: "skill"; skill: SkillId; aim: number }
  /** amount is the health actually lost. */
  | { type: "hit"; enemy: Enemy; amount: number }
  | { type: "kill"; enemy: Enemy; coins: number }
  | { type: "hurt"; amount: number }
  | { type: "shoot"; projectile: Projectile }
  | { type: "impact"; at: Vec }
  | { type: "hazard"; hazard: Hazard }
  | { type: "bossPhase"; enemy: Enemy; phase: number }
  | { type: "won" }
  | { type: "dead" };

const fresh = ({ x, y }: Vec): Pick<Unit, "hitAt" | "knock" | "chunkHp" | "walked" | "movedAt" | "from"> => ({
  walked: 0,
  movedAt: -Infinity,
  from: { x, y },
  hitAt: -Infinity,
  knock: { x: 0, y: 0 },
  chunkHp: 0,
});

/** Small seeded generator (mulberry32), so the same seed replays the same fight. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One attempt at a level: every combat rule, no rendering. Waves and the win belong to the level run. */
export class Battle {
  readonly hero: Hero;
  enemies: Enemy[] = [];
  phase: Phase = "playing";
  /** Milliseconds actually played; it stands still while nobody calls step(). */
  private now = 0;
  private endedAt = Infinity;
  private stopLeft = 0;
  private dashUntil = 0;
  private dashAngle = 0;
  private nextId = 0;
  /** Events raised between steps (spawn, finish), handed out by the next step. */
  private pending: BattleEvent[] = [];
  private readonly shots: Projectile[] = [];
  private readonly warnings: Hazard[] = [];
  private readonly rng: () => number;
  private readonly attackCooldown: Cooldown;
  private readonly skillCooldown: Cooldown;
  private readonly dashCooldown: Cooldown;

  constructor(
    private readonly grid: Grid & { readonly start: Vec },
    private readonly stats: HeroStats,
    private readonly balance: Balance,
    potions: number,
    seed = 1,
  ) {
    const { start } = grid;
    this.hero = { ...start, hp: stats.maxHp, potions, vx: 0, vy: 0, facing: 0, ...fresh(start) };
    this.rng = seeded(seed);
    this.attackCooldown = new Cooldown(stats.attackCooldownMs);
    this.skillCooldown = new Cooldown(stats.skillCooldownMs);
    this.dashCooldown = new Cooldown(stats.dashCooldownMs);
  }

  get projectiles(): readonly Projectile[] {
    return this.shots;
  }

  get hazards(): readonly Hazard[] {
    return this.warnings;
  }

  get dashing(): boolean {
    return this.now < this.dashUntil;
  }

  skillReadyIn(): number {
    return this.skillCooldown.remaining(this.now);
  }

  /** Milliseconds of play since the win or death; negative while the fight is on. */
  sinceEnd(): number {
    return this.now - this.endedAt;
  }

  /** The pause on impact: step() only counts it down, and the caller holds bodies and visuals. */
  get hitStopped(): boolean {
    return this.stopLeft > 0;
  }

  /** Milliseconds of play since the latest hit; Infinity if never hit. */
  sinceHit(unit: Unit): number {
    return this.now - unit.hitAt;
  }

  /** Moving by its own will and actually getting somewhere: not shoved, not stuck on a wall. */
  walking(unit: Unit): boolean {
    return (
      (unit.vx !== 0 || unit.vy !== 0) &&
      this.sinceHit(unit) >= HIT.knockbackMs &&
      this.now - unit.movedAt < FEEL.walkHoldMs
    );
  }

  /** Where the health bar ends: above unit.hp it is the white chunk, shrinking to zero over chunkMs. */
  chunk(unit: Unit): number {
    const left = Math.max(0, 1 - this.sinceHit(unit) / HIT.chunkMs);
    // A potion can lift hp above the chunk's old top.
    return unit.hp + Math.max(0, unit.chunkHp - unit.hp) * left;
  }

  /** Adds an enemy now; its spawn event comes out of the next step. */
  spawn(kind: EnemyId, at: Vec): Enemy {
    const enemy: Enemy = {
      ...at,
      id: this.nextId++,
      kind,
      hp: this.balance.enemies[kind].maxHp,
      brain: { phase: "chase", timerMs: 0, step: 0, n: 0 },
      slowUntil: -Infinity,
      slowMul: 1,
      vx: 0,
      vy: 0,
      facing: Math.PI,
      ...fresh(at),
    };
    this.enemies.push(enemy);
    this.pending.push({ type: "spawn", enemy });
    return enemy;
  }

  /** Ends the fight as won; the won event comes out of the next step. */
  finish(): void {
    if (this.phase === "playing") this.end("won", this.pending);
  }

  step(dtMs: number, intent: Intent): BattleEvent[] {
    // Every timer reads the clock, so holding it holds them all.
    if (this.hitStopped) {
      this.stopLeft -= dtMs;
      return [];
    }
    // The clock runs on after the end so the last white chunk still goes away.
    const before = this.now;
    this.now += dtMs;
    const events = this.pending.splice(0);
    if (this.phase !== "playing") return events;
    for (const unit of [this.hero, ...this.enemies]) this.trackWalk(unit, before);
    this.stepHero(intent, events);
    this.stepEnemies(dtMs, events);
    // Last, so a hit taken this step replaces the velocity chosen above.
    for (const unit of [this.hero, ...this.enemies]) this.knockBack(unit, dtMs);
    if (this.hero.hp <= 0) this.end("dead", events);
    return events;
  }

  /** Counts the ground gained since the last step, unless knockback set the velocity then. */
  private trackWalk(unit: Unit, before: number): void {
    const gained = Math.hypot(unit.x - unit.from.x, unit.y - unit.from.y);
    unit.from = { x: unit.x, y: unit.y };
    if (gained === 0 || before - unit.hitAt < HIT.knockbackMs) return;
    unit.walked += gained;
    unit.movedAt = this.now;
  }

  private stepHero(intent: Intent, events: BattleEvent[]): void {
    const { hero, stats } = this;
    const moving = intent.move.x !== 0 || intent.move.y !== 0;
    if (moving) hero.facing = Math.atan2(intent.move.y, intent.move.x);

    if (intent.potion) {
      const { hp, count } = usePotion(hero.hp, stats.maxHp, hero.potions, this.balance.potion.heal);
      hero.hp = hp;
      hero.potions = count;
    }
    if (intent.dash && this.dashCooldown.tryUse(this.now)) {
      this.dashUntil = this.now + stats.dashMs;
      this.dashAngle = hero.facing;
    }
    hero.vx = this.dashing ? Math.cos(this.dashAngle) * stats.dashSpeed : intent.move.x * stats.speed;
    hero.vy = this.dashing ? Math.sin(this.dashAngle) * stats.dashSpeed : intent.move.y * stats.speed;

    if (intent.skill && this.skillCooldown.tryUse(this.now)) {
      events.push({ type: "skill", skill: stats.skill, aim: this.aim(stats.skillRadius) });
      for (const { enemy, damage, slowMs, slowMul } of castSkill(stats.skill, stats, hero, this.enemies)) {
        this.hit(enemy, damage, events);
        if (slowMs > 0) Object.assign(enemy, { slowUntil: this.now + slowMs, slowMul });
      }
    }
    if (intent.attack && this.attackCooldown.tryUse(this.now)) {
      const target = nearestTarget(hero, this.enemies, stats.attackRange);
      events.push({ type: "swing", aim: this.aim(stats.attackRange) });
      if (target) this.hit(target, stats.attackDamage, events);
    }
    this.enemies = this.enemies.filter((enemy) => enemy.hp > 0);
  }

  /** Towards the nearest enemy within reach, otherwise where the hero last moved. */
  private aim(reach: number): number {
    const target = nearestTarget(this.hero, this.enemies, reach);
    return target ? Math.atan2(target.y - this.hero.y, target.x - this.hero.x) : this.hero.facing;
  }

  private hit(enemy: Enemy, damage: number, events: BattleEvent[]): void {
    const amount = this.damage(this.hero, enemy, damage);
    if (amount === 0) return;
    events.push({ type: "hit", enemy, amount });
    if (enemy.hp === 0) events.push({ type: "kill", enemy, coins: this.enemyDef(enemy).coins });
  }

  /** Returns the health actually lost; nothing else happens when that is zero. */
  private damage(attacker: Unit, target: Unit, damage: number): number {
    const hp = applyDamage(target.hp, damage);
    const lost = target.hp - hp;
    if (lost <= 0) return 0;
    target.chunkHp = this.chunk(target);
    target.hp = hp;
    target.hitAt = this.now;
    this.stopLeft = HIT.stopMs;
    const dx = target.x - attacker.x;
    const dy = target.y - attacker.y;
    // Standing on the same spot there is no "away", so push where the attacker is looking.
    const angle = dx || dy ? Math.atan2(dy, dx) : attacker.facing;
    target.knock = { x: Math.cos(angle), y: Math.sin(angle) };
    return lost;
  }

  /** Pushes a hit unit knockbackPx over knockbackMs, whatever the frame length. */
  private knockBack(unit: Unit, dtMs: number): void {
    const left = unit.hitAt + HIT.knockbackMs - this.now;
    if (left <= 0) return;
    // The velocity lasts one frame, so the last frame gets only the share that is left.
    const share = Math.min(1, left / dtMs);
    const speed = (HIT.knockbackPx / HIT.knockbackMs) * 1000 * share;
    unit.vx = unit.knock.x * speed;
    unit.vy = unit.knock.y * speed;
  }

  private stepEnemies(dtMs: number, events: BattleEvent[]): void {
    const { hero } = this;
    for (const enemy of this.enemies) {
      const def = this.enemyDef(enemy);
      const dist = Math.hypot(hero.x - enemy.x, hero.y - enemy.y);
      const { state, out } = BRAINS[def.behavior](
        {
          self: enemy,
          def,
          hero,
          dist,
          dtMs,
          now: this.now,
          rng: this.rng,
          adds: this.enemies.length - 1,
          chase: () => steer(this.grid, enemy, hero, def.bodyPx / 2),
        },
        enemy.brain,
      );
      enemy.brain = state;
      enemy.facing = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
      const slow = this.now < enemy.slowUntil ? enemy.slowMul : 1;
      const speed = def.speed * out.speedMul * slow;
      enemy.vx = (out.move?.x ?? 0) * speed;
      enemy.vy = (out.move?.y ?? 0) * speed;
      // The windup always ends in a strike; it lands only if the hero is still there and not dashing.
      if (out.strike && dist <= out.strike.reach && !this.dashing && hero.hp > 0) {
        const amount = this.damage(enemy, hero, Math.round(out.strike.damage * this.stats.damageTakenMul));
        if (amount > 0) events.push({ type: "hurt", amount });
      }
      // shortcut: shoot, hazard, summon, phase and invulnerable are ignored until the combat stream handles them.
    }
  }

  private end(phase: "won" | "dead", events: BattleEvent[]): void {
    this.phase = phase;
    this.endedAt = this.now;
    for (const unit of [this.hero, ...this.enemies]) unit.vx = unit.vy = 0;
    events.push({ type: phase });
  }

  private enemyDef(enemy: Enemy): EnemyDef {
    return this.balance.enemies[enemy.kind];
  }
}
