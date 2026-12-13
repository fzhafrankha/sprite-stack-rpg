import type { ModelName } from "../../stack/models";
import type { EnemyDef, EnemyId, Vec } from "../../types/shared";
import type { StatusId } from "../../types/status";
import type { Enemy, Hero } from "../battle";

/** An enemy's private memory between steps. phase "windup" lights the warning tint. */
export interface BrainState {
  phase: string;
  timerMs: number;
  /** Free counters for the brain: attack index, shots fired, and so on. */
  step: number;
  n: number;
}

export interface BrainCtx {
  self: Enemy;
  def: EnemyDef;
  hero: Hero;
  /** Pixels from self to the hero. */
  dist: number;
  dtMs: number;
  /** Battle clock in ms. */
  now: number;
  /** Seeded by the battle: the same seed gives the same choices. */
  rng: () => number;
  /** Living enemies other than self. */
  adds: number;
  /** Unit direction along walkable ground towards the hero, round walls. Computed on call. */
  chase(): Vec;
}

export interface BrainOut {
  /** Unit direction, or stand. */
  move: Vec | null;
  speedMul: number;
  /** Melee, checked at once against the hero's distance. */
  strike?: { reach: number; damage: number };
  /** Every shot of one cast, released in the same step. */
  shoot?: {
    angle: number;
    speed: number;
    damage: number;
    model: ModelName;
    /** Distance from the shooter at which the shot appears; at least muzzlePx. */
    startPx?: number;
    /** Put on the hero when the shot hits. */
    status?: StatusId;
  }[];
  /** Damage lands after delayMs if the hero is inside. All the areas of one cast are raised in the same step. */
  hazard?: {
    shape: "circle" | "line";
    x: number;
    y: number;
    radius: number;
    angle: number;
    length: number;
    delayMs: number;
    damage: number;
  }[];
  summon?: { kind: EnemyId; count: number };
  /** A new boss phase number, announced once. */
  phase?: number;
  invulnerable?: boolean;
}

export type Brain = (ctx: BrainCtx, s: BrainState) => { state: BrainState; out: BrainOut };

export type AttackId = "slam" | "charge" | "summon" | "volley" | "cleave" | "orbRing" | "shockLine" | "fireField";

/** The numbers of one boss attack. Fields an attack does not use are 0. */
export interface AttackDef {
  windupMs: number;
  cooldownMs: number;
  damage: number;
  radius: number;
  length: number;
  count: number;
  speed: number;
  /** Most of its kind alive at once: adds for summon, fire circles for fireField. */
  maxAlive: number;
  /** Summon only: who is called. */
  kind?: EnemyId;
}

export interface BossPhase {
  /** Starts once hp / maxHp is at or below this. */
  hpBelow: number;
  windupMul: number;
  speedMul: number;
  attacks: AttackId[];
}

export interface BossDef {
  /** Shown over its health bar. */
  name: string;
  phases: BossPhase[];
  attacks: Partial<Record<AttackId, AttackDef>>;
  /** Untouchable this long after a phase change. */
  invulnerableMs: number;
}
