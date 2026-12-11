import { BODY_SIZE, FEEL } from "../config/feel";
import { HIT } from "../config/hit";
import type { Balance, EnemyDef, EnemyId, HeroDef, Vec } from "../types/shared";
import { applyDamage, Cooldown, nearestTarget, usePotion } from "./combat";
import { stepEnemy, type EnemyState } from "./enemyAi";
import { WaveRunner, type Level, type LevelDef } from "./level";
import { steer } from "./path";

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
  ai: EnemyState;
}

export type BattleEvent =
  | { type: "spawn"; enemy: Enemy }
  | { type: "swing"; aim: number }
  | { type: "spin"; aim: number }
  /** amount is the health actually lost. */
  | { type: "hit"; enemy: Enemy; amount: number }
  | { type: "kill"; enemy: Enemy; coins: number }
  | { type: "hurt"; amount: number }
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

/** One attempt at a level: every combat rule, no rendering. */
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
  private readonly def: HeroDef;
  private readonly runner: WaveRunner;
  private readonly attackCooldown: Cooldown;
  private readonly skillCooldown: Cooldown;
  private readonly dashCooldown: Cooldown;

  constructor(
    private readonly level: Level,
    waves: LevelDef["waves"],
    private readonly balance: Balance,
    potions: number,
  ) {
    this.def = balance.heroes.knight;
    this.hero = { ...level.start, hp: this.def.maxHp, potions, vx: 0, vy: 0, facing: 0, ...fresh(level.start) };
    this.runner = new WaveRunner(waves);
    this.attackCooldown = new Cooldown(this.def.attackCooldownMs);
    this.skillCooldown = new Cooldown(this.def.skillCooldownMs);
    this.dashCooldown = new Cooldown(this.def.dashCooldownMs);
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

  step(dtMs: number, intent: Intent): BattleEvent[] {
    // Every timer reads the clock, so holding it holds them all.
    if (this.hitStopped) {
      this.stopLeft -= dtMs;
      return [];
    }
    // The clock runs on after the end so the last white chunk still goes away.
    const before = this.now;
    this.now += dtMs;
    if (this.phase !== "playing") return [];
    const events: BattleEvent[] = [];
    for (const unit of [this.hero, ...this.enemies]) this.trackWalk(unit, before);
    this.stepHero(intent, events);
    this.stepEnemies(dtMs, events);
    // Last, so a hit taken this step replaces the velocity chosen above.
    for (const unit of [this.hero, ...this.enemies]) this.knockBack(unit, dtMs);
    if (this.hero.hp <= 0) {
      this.end("dead", events);
      return events;
    }
    this.stepWaves(events);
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
    const { hero, def } = this;
    const moving = intent.move.x !== 0 || intent.move.y !== 0;
    if (moving) hero.facing = Math.atan2(intent.move.y, intent.move.x);

    if (intent.potion) {
      const { hp, count } = usePotion(hero.hp, def.maxHp, hero.potions, this.balance.potion.heal);
      hero.hp = hp;
      hero.potions = count;
    }
    if (intent.dash && this.dashCooldown.tryUse(this.now)) {
      this.dashUntil = this.now + def.dashMs;
      this.dashAngle = hero.facing;
    }
    hero.vx = this.dashing ? Math.cos(this.dashAngle) * def.dashSpeed : intent.move.x * def.speed;
    hero.vy = this.dashing ? Math.sin(this.dashAngle) * def.dashSpeed : intent.move.y * def.speed;

    if (intent.skill && this.skillCooldown.tryUse(this.now)) {
      events.push({ type: "spin", aim: this.aim(def.skillRadius) });
      for (const enemy of this.enemies) {
        if (Math.hypot(enemy.x - hero.x, enemy.y - hero.y) <= def.skillRadius) {
          this.hit(enemy, def.skillDamage, events);
        }
      }
    }
    if (intent.attack && this.attackCooldown.tryUse(this.now)) {
      const target = nearestTarget(hero, this.enemies, def.attackRange);
      events.push({ type: "swing", aim: this.aim(def.attackRange) });
      if (target) this.hit(target, def.attackDamage, events);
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
      const { state, strike, move } = stepEnemy(enemy.ai, dist, def, dtMs);
      enemy.ai = state;
      enemy.facing = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
      const way = move ? steer(this.level, enemy, hero, BODY_SIZE / 2) : { x: 0, y: 0 };
      enemy.vx = way.x * def.speed;
      enemy.vy = way.y * def.speed;
      // The windup always ends in a strike; it lands only if the hero is still there and not dashing.
      if (strike && dist <= def.attackRange && !this.dashing && hero.hp > 0) {
        const amount = this.damage(enemy, hero, def.damage);
        if (amount > 0) events.push({ type: "hurt", amount });
      }
    }
  }

  private stepWaves(events: BattleEvent[]): void {
    const wave = this.runner.next(this.enemies.length);
    wave?.forEach((kind, i) => {
      const spawn = this.level.spawns[i % this.level.spawns.length]!;
      const enemy: Enemy = {
        ...spawn,
        id: this.nextId++,
        kind,
        hp: this.balance.enemies[kind].maxHp,
        ai: { phase: "chase", timerMs: 0 },
        vx: 0,
        vy: 0,
        facing: Math.PI,
        ...fresh(spawn),
      };
      this.enemies.push(enemy);
      events.push({ type: "spawn", enemy });
    });
    if (this.runner.cleared) this.end("won", events);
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
