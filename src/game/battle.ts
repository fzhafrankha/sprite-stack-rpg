import { BODY_SIZE } from "../config/feel";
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
  | { type: "hit"; enemy: Enemy }
  | { type: "kill"; enemy: Enemy; coins: number }
  | { type: "hurt" }
  | { type: "won" }
  | { type: "dead" };

/** One attempt at a level: every combat rule, no rendering. */
export class Battle {
  readonly hero: Hero;
  enemies: Enemy[] = [];
  phase: Phase = "playing";
  /** Milliseconds actually played; it stands still while nobody calls step(). */
  private now = 0;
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
    this.hero = { ...level.start, hp: this.def.maxHp, potions, vx: 0, vy: 0, facing: 0 };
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

  step(dtMs: number, intent: Intent): BattleEvent[] {
    if (this.phase !== "playing") return [];
    this.now += dtMs;
    const events: BattleEvent[] = [];
    this.stepHero(intent, events);
    this.stepEnemies(dtMs, events);
    if (this.hero.hp <= 0) {
      this.end("dead", events);
      return events;
    }
    this.stepWaves(events);
    return events;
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
    if (enemy.hp <= 0) return;
    enemy.hp = applyDamage(enemy.hp, damage);
    events.push({ type: "hit", enemy });
    if (enemy.hp === 0) events.push({ type: "kill", enemy, coins: this.enemyDef(enemy).coins });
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
        hero.hp = applyDamage(hero.hp, def.damage);
        events.push({ type: "hurt" });
      }
    }
  }

  private stepWaves(events: BattleEvent[]): void {
    const wave = this.runner.next(this.enemies.length);
    wave?.forEach((kind, i) => {
      const enemy: Enemy = {
        ...this.level.spawns[i % this.level.spawns.length]!,
        id: this.nextId++,
        kind,
        hp: this.balance.enemies[kind].maxHp,
        ai: { phase: "chase", timerMs: 0 },
        vx: 0,
        vy: 0,
        facing: Math.PI,
      };
      this.enemies.push(enemy);
      events.push({ type: "spawn", enemy });
    });
    if (this.runner.cleared) this.end("won", events);
  }

  private end(phase: "won" | "dead", events: BattleEvent[]): void {
    this.phase = phase;
    for (const unit of [this.hero, ...this.enemies]) unit.vx = unit.vy = 0;
    events.push({ type: phase });
  }

  private enemyDef(enemy: Enemy): EnemyDef {
    return this.balance.enemies[enemy.kind];
  }
}
