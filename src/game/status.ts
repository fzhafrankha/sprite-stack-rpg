import type { Vec } from "../types/shared";
import type { StatusId, StatusView, ZoneDef } from "../types/status";

/** What a level puts on the hero: its biome's ambient status and its zones. */
export interface StatusEnv {
  ambient: StatusId | null;
  zones: readonly ZoneDef[];
}

export const NO_STATUS_ENV: StatusEnv = { ambient: null, zones: [] };

/** What the battle applies to the hero this step. */
export interface StatusStep {
  /** Damage dealt this step, before armor. */
  damage: number;
  /** Multiplies the hero's speed. */
  speedMul: number;
  /** 0 grips as normal; towards 1 the hero keeps sliding (ice). */
  slide: number;
}

/** Text the HUD shows for each status. */
export const STATUS_LABEL: Record<StatusId, string> = { poison: "Poisoned", burn: "Burning", slow: "Slowed", cold: "Freezing" };

/**
 * The hero's statuses. Pure and step-driven like Battle, so tests can run it without a scene.
 * shortcut: a stub that never affects the hero; the combat stream fills it in.
 */
export class HeroStatus {
  constructor(readonly env: StatusEnv = NO_STATUS_ENV) {}

  /** Adds or refreshes a status: from a hit (the ice shaman's shard slows) or a zone. */
  apply(_id: StatusId): void {}

  /** Advances by dtMs with the hero's feet at `at`, in pixels. */
  step(_dtMs: number, _at: Vec): StatusStep {
    return { damage: 0, speedMul: 1, slide: 0 };
  }

  /** What the HUD lists, in a stable order. */
  views(): StatusView[] {
    return [];
  }
}
