import { BOSSES, COMBAT } from "../config/enemies";
import { BODY_SIZE, FEEL } from "../config/feel";
import { HIT } from "../config/hit";
import { ITEMS } from "../config/shop";
import { ENEMY_STATUS, STORM } from "../config/status";
import type { ModelName } from "../stack/models";
import type { Balance, EnemyDef, EnemyId, HeroStats, ItemId, SkillId, SwordEffect, Vec } from "../types/shared";
import { applyDamage, Cooldown, nearestTarget, usePotion } from "./combat";
import { inflict, noAilments, tickAilments, type Ailments } from "./effects";
import { BRAINS, hpFloor } from "./enemies";
import { inHazard, openBetween } from "./enemies/threats";
import type { BrainState, BrainOut } from "./enemies/types";
import { TILE_SIZE } from "./levelMap";
import { clearSpot, steer, type Grid } from "./path";
import { castSkill } from "./skills";
import { stormAt } from "./storm";
import { HeroStatus, NO_STATUS_ENV, type StatusEnv } from "./status";
import type { StatusId, StatusView } from "../types/status";

export interface Intent {
  move: Vec;
  attack: boolean;
  skill: boolean;
  dash: boolean;
  potion: boolean;
  item?: boolean;
}

/** The consumable in the item slot, as a level starts. */
export interface ItemSlot {
  id: ItemId;
  count: number;
}

export type Phase = "playing" | "won" | "dead";

export type Hold = "frozen" | "stunned";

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
  /** Share of the normal distance the latest hit knocks this far. */
  push: number;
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
  /** How many of the slot item are left. */
  items: number;
}

export interface Enemy extends Unit {
  id: number;
  kind: EnemyId;
  brain: BrainState;
  /** Until this battle time the enemy moves at slowMul of its speed. */
  slowUntil: number;
  slowMul: number;
  /** Until this battle time the enemy is frozen or stunned: it neither moves, attacks nor counts down. */
  heldUntil: number;
  heldAs: Hold;
  /** Burn and poison left on it by the hero. */
  ailments: Ailments;
  /** A boss between phases: hits do no damage. Set from the brain each step. */
  invulnerable?: boolean;
  /** Id of the boss that called it; it dissolves with him. */
  summoner?: number;
}

/** A thrown or fired shot in flight. */
export interface Projectile extends Vec {
  id: number;
  vx: number;
  vy: number;
  damage: number;
  model: ModelName;
  /** Put on the hero if it lands. */
  status?: StatusId;
}

/** A warned area: damage lands when leftMs reaches 0, on a hero inside it. */
export type Hazard = NonNullable<BrainOut["hazard"]>[number] & {
  id: number;
  leftMs: number;
  /** Id of the enemy that raised it; it goes when that enemy dies. */
  owner: number;
  /** Leaves a poison puddle this long where it lands; 0 none. */
  puddleMs: number;
};

/** Poison left on the ground by a slam. */
export interface Puddle extends Vec {
  id: number;
  radius: number;
  leftMs: number;
}

export type BattleEvent =
  | { type: "spawn"; enemy: Enemy }
  | { type: "swing"; aim: number }
  /** chain: where the lightning struck, in jump order, as they stood at the cast. */
  | { type: "skill"; skill: SkillId; aim: number; chain?: Vec[] }
  /** amount is the health actually lost; sword marks a blow of the blade, "double" its second strike. */
  | { type: "hit"; enemy: Enemy; amount: number; sword?: "hit" | "double" }
  /** Health an enemy lost to burn or poison: no blow, so no hit stop or knockback. */
  | { type: "ailment"; enemy: Enemy; amount: number }
  | { type: "item"; item: ItemId }
  /** The Item action did nothing: none left, or nothing for it to do. Nothing is used up. */
  | { type: "deny" }
  | { type: "kill"; enemy: Enemy; coins: number }
  | { type: "hurt"; amount: number }
  /** Health lost to a status: no blow, so no hit stop, knockback or shake. */
  | { type: "tick"; amount: number }
  | { type: "shoot"; projectile: Projectile }
  | { type: "impact"; at: Vec }
  | { type: "hazard"; hazard: Hazard }
  | { type: "bossPhase"; enemy: Enemy; phase: number }
  | { type: "won" }
  | { type: "dead" };

const fresh = ({ x, y }: Vec): Pick<Unit, "hitAt" | "knock" | "push" | "chunkHp" | "walked" | "movedAt" | "from"> => ({
  walked: 0,
  movedAt: -Infinity,
  from: { x, y },
  hitAt: -Infinity,
  knock: { x: 0, y: 0 },
  push: 1,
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
  /** The hero's poison, burn, slow and cold; Battle applies what its step returns. */
  readonly status: HeroStatus;
  enemies: Enemy[] = [];
  phase: Phase = "playing";
  /** Test mode: nothing takes the hero's health. */
  god = false;
  /** Every hit on the hero is multiplied by this. Writable: assist mode can be switched mid-level. */
  damageTakenMul: number;
  /** Milliseconds actually played; it stands still while nobody calls step(). */
  private now = 0;
  private endedAt = Infinity;
  private stopLeft = 0;
  private dashUntil = 0;
  private dashAngle = 0;
  private shieldUntil = 0;
  private tonicUntil = 0;
  /** The slot's consumable; hero.items counts it. */
  readonly item: ItemId | null;
  private nextId = 0;
  /** Sword blows that have landed, for every n-th striking twice. */
  private blows = 0;
  /** Events raised between steps (spawn, finish), handed out by the next step. */
  private pending: BattleEvent[] = [];
  private readonly shots: Projectile[] = [];
  private readonly warnings: Hazard[] = [];
  private readonly pools: Puddle[] = [];
  private nextThreat = 0;
  /** The hero's own velocity of the last step, before knockback; ice eases out of it. */
  private readonly glide: Vec = { x: 0, y: 0 };
  /** The hero only moved because the wind pushed him, so it is no walk. */
  private drifting = false;
  private readonly rng: () => number;
  private readonly attackCooldown: Cooldown;
  private readonly skillCooldown: Cooldown;
  private readonly dashCooldown: Cooldown;

  constructor(
    private readonly grid: Grid & { readonly start: Vec },
    readonly stats: Readonly<HeroStats>,
    private readonly balance: Balance,
    potions: number,
    seed = 1,
    env: StatusEnv = NO_STATUS_ENV,
    slot: ItemSlot | null = null,
  ) {
    this.status = new HeroStatus(env, stats.resist);
    this.item = slot?.id ?? null;
    const { start } = grid;
    this.hero = { ...start, hp: stats.maxHp, potions, items: slot?.count ?? 0, vx: 0, vy: 0, facing: 0, ...fresh(start) };
    this.rng = seeded(seed);
    this.damageTakenMul = stats.damageTakenMul;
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

  get puddles(): readonly Puddle[] {
    return this.pools;
  }

  get dashing(): boolean {
    return this.now < this.dashUntil;
  }

  get shieldLeftMs(): number {
    return Math.max(0, this.shieldUntil - this.now);
  }

  get tonicLeftMs(): number {
    return Math.max(0, this.tonicUntil - this.now);
  }

  /** What an enemy visibly suffers from, the worst first. */
  ailmentOf(enemy: Enemy): SwordEffect["status"] | null {
    if (enemy.ailments.left.burn > 0) return "burn";
    if (enemy.ailments.left.poison > 0) return "poison";
    return this.now < enemy.slowUntil ? "slow" : null;
  }

  /** Whether an enemy is frozen or stunned right now. */
  holdOf(enemy: Enemy): Hold | null {
    return this.now < enemy.heldUntil ? enemy.heldAs : null;
  }

  /** The hero's statuses as the HUD lists them. */
  statusViews(): StatusView[] {
    return this.status.views();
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
      heldUntil: -Infinity,
      heldAs: "stunned",
      ailments: noAilments(),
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

  /** Test mode: every living enemy falls now; the kill events come out of the next step. */
  killAll(): void {
    for (const enemy of this.enemies) {
      enemy.hp = 0;
      enemy.hitAt = this.now;
      this.fell(enemy, this.pending);
    }
    this.enemies = [];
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
    this.stepHero(dtMs, intent, events);
    this.stepAilments(dtMs, events);
    this.stepThreats(dtMs, events);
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
    if (gained === 0 || before - unit.hitAt < HIT.knockbackMs || (unit === this.hero && this.drifting)) return;
    unit.walked += gained;
    unit.movedAt = this.now;
  }

  private stepHero(dtMs: number, intent: Intent, events: BattleEvent[]): void {
    const { hero, stats } = this;
    const moving = intent.move.x !== 0 || intent.move.y !== 0;
    if (moving) hero.facing = Math.atan2(intent.move.y, intent.move.x);

    if (intent.potion) {
      const { hp, count } = usePotion(hero.hp, stats.maxHp, hero.potions, this.balance.potion.heal);
      hero.hp = hp;
      hero.potions = count;
    }
    if (intent.item) this.useItem(events);
    if (intent.dash && this.dashCooldown.tryUse(this.now)) {
      this.dashUntil = this.now + stats.dashMs;
      this.dashAngle = hero.facing;
    }
    const { damage, speedMul, slide } = this.status.step(dtMs, hero);
    // A dash slips the grasping hands, also ones that close on him in the middle of it.
    if (this.dashing) this.status.release();
    if (damage > 0) this.ail(damage, events);
    const speed = stats.speed * speedMul;
    const wantX = this.dashing ? Math.cos(this.dashAngle) * stats.dashSpeed : intent.move.x * speed;
    const wantY = this.dashing ? Math.sin(this.dashAngle) * stats.dashSpeed : intent.move.y * speed;
    // What a dash leaves behind glides on at no more than a walk, so ice never carries a dodge onwards.
    const over = Math.hypot(this.glide.x, this.glide.y) / speed;
    if (!this.dashing && over > 1) {
      this.glide.x /= over;
      this.glide.y /= over;
    }
    // The share of the way to the wanted velocity, whatever the frame length; all of it off the ice and in a dash.
    const grip = this.dashing ? 1 : 1 - (slide * stats.slideMul) ** ((dtMs * 60) / 1000);
    hero.vx = this.glide.x += (wantX - this.glide.x) * grip;
    hero.vy = this.glide.y += (wantY - this.glide.y) * grip;
    // The gust is added on top, outside the glide, so ice does not pile it up.
    const gust = this.status.env.storm ? stormAt(this.status.clockMs) : null;
    // The wind never takes him into quicksand, nor drags him about once he is in it.
    const blown =
      gust?.phase === "blow" && !this.status.onQuicksand(hero) && !this.status.onQuicksand({ x: hero.x + gust.dir * STORM.holdPx, y: hero.y });
    if (blown) hero.vx += gust.dir * STORM.pushPxPerSec;
    this.drifting = blown && this.glide.x === 0 && this.glide.y === 0;

    const power = this.tonicLeftMs > 0 ? ITEMS.tonic.damageMul : 1;
    if (intent.skill && this.skillCooldown.tryUse(this.now)) {
      const hits = castSkill(stats.skill, stats, hero, this.enemies, (a, b) => openBetween(this.grid, a, b, 0));
      const chain = stats.skill === "chainLightning" ? hits.map(({ enemy: { x, y } }) => ({ x, y })) : undefined;
      events.push({ type: "skill", skill: stats.skill, aim: this.aim(stats.skillRadius), ...(chain && { chain }) });
      hero.hp = Math.min(stats.maxHp, hero.hp + stats.skillHeal);
      if (stats.skillShieldMs > 0) this.shieldUntil = this.now + stats.skillShieldMs;
      for (const { enemy, damage, slowMs, slowMul, burnMs, holdMs } of hits) {
        this.hit(enemy, Math.round(damage * power), events);
        // A boss between phases shrugs off the cold as well.
        if (slowMs > 0 && !enemy.invulnerable) Object.assign(enemy, { slowUntil: this.now + slowMs, slowMul });
        if (burnMs > 0) this.afflict(enemy, { status: "burn", ms: burnMs });
        if (holdMs > 0) this.hold(enemy, stats.skill === "frostNova" ? "frozen" : "stunned", holdMs);
      }
    }
    if (intent.attack && this.attackCooldown.tryUse(this.now)) {
      const target = nearestTarget(hero, this.enemies, stats.attackRange);
      events.push({ type: "swing", aim: this.aim(stats.attackRange) });
      if (target) this.strike(target, power, events);
    }
    this.enemies = this.enemies.filter((enemy) => enemy.hp > 0);
  }

  /** One swing of the blade landing, with everything the sword does. */
  private strike(target: Enemy, power: number, events: BattleEvent[]): void {
    const { attackDamage, bossMul, knockbackMul, doubleEvery, onHit } = this.stats;
    const damage = Math.round(attackDamage * power * (target.kind in BOSSES ? bossMul : 1));
    if (this.hit(target, damage, events, "hit", knockbackMul) > 0 && doubleEvery > 0 && ++this.blows % doubleEvery === 0) {
      this.hit(target, damage, events, "double", knockbackMul);
    }
    if (onHit) this.afflict(target, onHit);
  }

  /** A sword's or a skill's status on a living enemy that can be hurt; a boss takes a weaker, shorter one. */
  private afflict(enemy: Enemy, { status, ms }: SwordEffect): void {
    if (enemy.hp <= 0 || enemy.invulnerable) return;
    const boss = enemy.kind in BOSSES;
    const capMs = boss ? ENEMY_STATUS.boss.ailmentMaxMs : Infinity;
    if (status !== "slow") return inflict(enemy.ailments, { status, ms }, capMs);
    const mul = boss ? Math.max(ENEMY_STATUS.slow.speedMul, ENEMY_STATUS.boss.slowSpeedMul) : ENEMY_STATUS.slow.speedMul;
    // A stronger slow still running (the nova's) is left alone.
    if (this.now < enemy.slowUntil && enemy.slowMul < mul) return;
    enemy.slowMul = mul;
    enemy.slowUntil = this.now + Math.min(ms, capMs);
  }

  /** Freezes or stuns a living enemy that can be hurt; a boss only for a moment. */
  private hold(enemy: Enemy, as: Hold, ms: number): void {
    if (enemy.hp <= 0 || enemy.invulnerable) return;
    enemy.heldAs = as;
    enemy.heldUntil = this.now + (enemy.kind in BOSSES ? Math.min(ms, ENEMY_STATUS.boss.holdMaxMs) : ms);
  }

  private useItem(events: BattleEvent[]): void {
    const { hero, item } = this;
    if (item === null) return;
    if (hero.items <= 0 || !this.applyItem(item, events)) {
      events.push({ type: "deny" });
      return;
    }
    hero.items--;
    events.push({ type: "item", item });
  }

  /** False when the item would do nothing, so it is kept. */
  private applyItem(item: ItemId, events: BattleEvent[]): boolean {
    switch (item) {
      case "antidote":
        return this.status.cure();
      case "hotDrink":
        return this.status.warm(ITEMS.hotDrink.warmMs);
      case "tonic":
        if (this.tonicLeftMs > 0) return false;
        this.tonicUntil = this.now + ITEMS.tonic.durationMs;
        return true;
      case "bomb": {
        const { hero } = this;
        const near = this.enemies.filter(
          (e) => e.hp > 0 && !e.invulnerable && Math.hypot(e.x - hero.x, e.y - hero.y) <= ITEMS.bomb.radius,
        );
        for (const enemy of near) this.hit(enemy, ITEMS.bomb.damage, events);
        return near.length > 0;
      }
    }
  }

  private stepAilments(dtMs: number, events: BattleEvent[]): void {
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      const due = tickAilments(enemy.ailments, dtMs);
      if (due === 0 || enemy.invulnerable) continue;
      const hp = this.hpAfter(enemy, due);
      const amount = enemy.hp - hp;
      if (amount <= 0) continue;
      enemy.hp = hp;
      events.push({ type: "ailment", enemy, amount });
      if (hp > 0) continue;
      // The corpse and its gravestone time themselves from the last hit.
      enemy.hitAt = this.now;
      this.fell(enemy, events);
    }
    this.enemies = this.enemies.filter((enemy) => enemy.hp > 0);
  }

  /** Damage of a status, through armor and assist; at least 1, so no armor makes it vanish. */
  private ail(damage: number, events: BattleEvent[]): void {
    if (this.god) return;
    const { hero } = this;
    const amount = Math.min(hero.hp, Math.max(1, Math.round(damage * this.damageTakenMul)));
    if (amount <= 0) return;
    hero.hp -= amount;
    events.push({ type: "tick", amount });
  }

  /** Towards the nearest enemy within reach, otherwise where the hero last moved. */
  private aim(reach: number): number {
    const target = nearestTarget(this.hero, this.enemies, reach);
    return target ? Math.atan2(target.y - this.hero.y, target.x - this.hero.x) : this.hero.facing;
  }

  /** Returns the health the enemy lost. */
  private hit(enemy: Enemy, damage: number, events: BattleEvent[], sword?: "hit" | "double", push = 1): number {
    // Already gone this step (a dissolved summon).
    if (enemy.hp <= 0) return 0;
    // An untouchable boss still answers with a hit of 0, so the player sees the blow was blocked.
    const amount = enemy.invulnerable ? 0 : this.damage(this.hero, enemy, damage, push);
    events.push({ type: "hit", enemy, amount, ...(sword && { sword }) });
    if (amount > 0 && enemy.hp <= 0) this.fell(enemy, events);
    return amount;
  }

  private fell(enemy: Enemy, events: BattleEvent[]): void {
    events.push({ type: "kill", enemy, coins: Math.round(this.enemyDef(enemy).coins * this.stats.coinMul) });
    if (enemy.kind in BOSSES) this.dissolve(enemy, events);
  }

  /** A fallen boss takes what he called and what he warned of with him; none of it pays coins. */
  private dissolve(boss: Enemy, events: BattleEvent[]): void {
    for (const other of this.enemies) {
      if (other.summoner !== boss.id || other.hp <= 0) continue;
      this.damage(boss, other, other.hp);
      events.push({ type: "kill", enemy: other, coins: 0 });
    }
    for (let i = this.warnings.length - 1; i >= 0; i--) if (this.warnings[i]!.owner === boss.id) this.warnings.splice(i, 1);
  }

  /** Returns the health actually lost; nothing else happens when that is zero. */
  private damage(attacker: Vec & { facing: number }, target: Unit, damage: number, push = 1): number {
    const hp = this.hpAfter(target, damage);
    const lost = target.hp - hp;
    if (lost <= 0) return 0;
    target.chunkHp = this.chunk(target);
    target.hp = hp;
    target.hitAt = this.now;
    target.push = push;
    this.stopLeft = HIT.stopMs;
    const dx = target.x - attacker.x;
    const dy = target.y - attacker.y;
    // Standing on the same spot there is no "away", so push where the attacker is looking.
    const angle = dx || dy ? Math.atan2(dy, dx) : attacker.facing;
    target.knock = { x: Math.cos(angle), y: Math.sin(angle) };
    return lost;
  }

  /** A boss stops at the next phase threshold, however hard the blow. */
  private hpAfter(target: Unit, damage: number): number {
    const floor = "kind" in target ? hpFloor(target as Enemy, this.enemyDef(target as Enemy).maxHp) : 0;
    return Math.min(target.hp, Math.max(applyDamage(target.hp, damage), floor));
  }

  /** Pushes a hit unit knockbackPx over knockbackMs, whatever the frame length. */
  private knockBack(unit: Unit, dtMs: number): void {
    const left = unit.hitAt + HIT.knockbackMs - this.now;
    const mul = "kind" in unit ? this.enemyDef(unit as Enemy).knockbackMul : 1;
    // A unit that stands firm (mul 0) keeps walking its own way.
    if (left <= 0 || mul === 0) return;
    // The velocity lasts one frame, so the last frame gets only the share that is left.
    const share = Math.min(1, left / dtMs);
    const speed = (HIT.knockbackPx / HIT.knockbackMs) * 1000 * share * mul * unit.push;
    unit.vx = unit.knock.x * speed;
    unit.vy = unit.knock.y * speed;
  }

  private stepEnemies(dtMs: number, events: BattleEvent[]): void {
    const { hero } = this;
    // Summoned goblins join the list at once but think from the next step.
    const count = this.enemies.length;
    for (let i = 0; i < count; i++) {
      const enemy = this.enemies[i]!;
      // The brain is not asked at all, so a windup stands still with everything else.
      if (this.holdOf(enemy)) {
        enemy.vx = enemy.vy = 0;
        continue;
      }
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
      enemy.invulnerable = out.invulnerable ?? false;
      enemy.facing = Math.atan2(hero.y - enemy.y, hero.x - enemy.x);
      const slow = this.now < enemy.slowUntil ? enemy.slowMul : 1;
      const speed = def.speed * out.speedMul * slow;
      enemy.vx = (out.move?.x ?? 0) * speed;
      enemy.vy = (out.move?.y ?? 0) * speed;
      // The windup always ends in a strike; it lands only if the hero is still there and not dashing.
      if (out.strike && dist <= out.strike.reach) this.hurtHero(enemy, out.strike.damage, events, def.inflicts);
      for (const shot of out.shoot ?? []) this.fire(enemy, shot, events);
      for (const area of out.hazard ?? []) this.warn(area, enemy, events);
      if (out.summon) this.summon(enemy, out.summon);
      if (out.phase !== undefined) events.push({ type: "bossPhase", enemy, phase: out.phase });
    }
  }

  /** Hurts the hero unless dashing; `from` is where the blow comes from, for the knockback. */
  private hurtHero(from: Vec & { facing?: number }, damage: number, events: BattleEvent[], status?: StatusId): void {
    const { hero } = this;
    if (this.god || this.dashing || this.shieldLeftMs > 0 || hero.hp <= 0) return;
    const attacker = { x: from.x, y: from.y, facing: from.facing ?? 0 };
    const amount = this.damage(attacker, hero, Math.round(damage * this.damageTakenMul));
    if (amount === 0) return;
    events.push({ type: "hurt", amount });
    if (status) this.status.apply(status);
  }

  private fire(from: Vec, shot: NonNullable<BrainOut["shoot"]>[number], events: BattleEvent[]): void {
    if (this.shots.length >= COMBAT.maxProjectiles) return;
    const [cos, sin] = [Math.cos(shot.angle), Math.sin(shot.angle)];
    const start = Math.max(COMBAT.muzzlePx, shot.startPx ?? 0);
    const projectile: Projectile = {
      id: this.nextThreat++,
      x: from.x + cos * start,
      y: from.y + sin * start,
      vx: cos * shot.speed,
      vy: sin * shot.speed,
      damage: shot.damage,
      model: shot.model,
      ...(shot.status && { status: shot.status }),
    };
    this.shots.push(projectile);
    events.push({ type: "shoot", projectile });
  }

  private warn(hazard: NonNullable<BrainOut["hazard"]>[number], owner: Enemy, events: BattleEvent[]): void {
    if (this.warnings.length >= COMBAT.maxHazards) return;
    const { puddleMs } = this.enemyDef(owner);
    const warned: Hazard = { ...hazard, id: this.nextThreat++, leftMs: hazard.delayMs, owner: owner.id, puddleMs };
    this.warnings.push(warned);
    events.push({ type: "hazard", hazard: warned });
  }

  private summon(boss: Enemy, { kind, count }: NonNullable<BrainOut["summon"]>): void {
    const half = this.balance.enemies[kind].bodyPx / 2;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.PI / 2;
      const ring = { x: boss.x + Math.cos(angle) * COMBAT.summonRingPx, y: boss.y + Math.sin(angle) * COMBAT.summonRingPx };
      // Only where the boss can see: a spot past a wall or a gate could be one nobody can reach.
      const at = openBetween(this.grid, boss, ring, half) ? clearSpot(this.grid, ring, half) : { x: boss.x, y: boss.y };
      this.spawn(kind, at).summoner = boss.id;
    }
  }

  /** Shots fly on and stop at walls or the hero; warned areas count down and hurt whoever is still inside. */
  private stepThreats(dtMs: number, events: BattleEvent[]): void {
    const { hero, shots, warnings } = this;
    const reach = COMBAT.projectileRadiusPx + BODY_SIZE / 2;
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i]!;
      shot.x += (shot.vx * dtMs) / 1000;
      shot.y += (shot.vy * dtMs) / 1000;
      const wall = this.grid.solid(Math.floor(shot.x / TILE_SIZE), Math.floor(shot.y / TILE_SIZE));
      const struck = !wall && !this.dashing && hero.hp > 0 && Math.hypot(hero.x - shot.x, hero.y - shot.y) <= reach;
      if (!wall && !struck) continue;
      shots.splice(i, 1);
      events.push({ type: "impact", at: { x: shot.x, y: shot.y } });
      if (struck) this.hurtHero({ x: shot.x, y: shot.y }, shot.damage, events, shot.status);
    }
    this.stepPuddles(dtMs);
    for (let i = warnings.length - 1; i >= 0; i--) {
      const area = warnings[i]!;
      // A held enemy's warning waits with it.
      if (this.enemies.some((enemy) => enemy.id === area.owner && this.holdOf(enemy))) continue;
      area.leftMs -= dtMs;
      if (area.leftMs > 0) continue;
      warnings.splice(i, 1);
      // A blow does not reach through a wall; a marker with no damage only warns.
      const reaches = area.damage > 0 && inHazard(area, hero) && openBetween(this.grid, area, hero, 0);
      if (reaches) this.hurtHero(area, area.damage, events);
      if (area.puddleMs > 0) this.spill(area);
    }
  }

  /** The oldest puddle makes room, so a crowd of corpses stays cheap to draw. */
  private spill({ x, y, radius, puddleMs }: Hazard): void {
    if (this.pools.length >= COMBAT.maxPuddles) this.pools.shift();
    this.pools.push({ id: this.nextThreat++, x, y, radius, leftMs: puddleMs });
  }

  /** Standing in a puddle keeps the poison fresh; a dash crosses it clean, and poison does not reach through a wall. */
  private stepPuddles(dtMs: number): void {
    const { hero, pools } = this;
    for (let i = pools.length - 1; i >= 0; i--) {
      const pool = pools[i]!;
      pool.leftMs -= dtMs;
      if (pool.leftMs <= 0) {
        pools.splice(i, 1);
        continue;
      }
      const inside = Math.hypot(hero.x - pool.x, hero.y - pool.y) <= pool.radius;
      if (inside && !this.dashing && openBetween(this.grid, pool, hero, 0)) this.status.apply("poison");
    }
  }

  private end(phase: "won" | "dead", events: BattleEvent[]): void {
    this.phase = phase;
    this.endedAt = this.now;
    for (const unit of [this.hero, ...this.enemies]) unit.vx = unit.vy = 0;
    // Nothing flies or counts down once the fight is over.
    this.shots.length = this.warnings.length = this.pools.length = 0;
    this.status.clear();
    events.push({ type: phase });
  }

  private enemyDef(enemy: Enemy): EnemyDef {
    return this.balance.enemies[enemy.kind];
  }
}
