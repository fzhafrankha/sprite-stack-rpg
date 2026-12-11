import { FEEL } from "../config/feel";

const { fallMs, holdMs, fadeMs, dropPx, seenMs, flashMs } = FEEL.death;

/** Length of the death animation, on the battle clock, so hit stop and pause hold it. */
export const DEATH_MS = fallMs + holdMs + fadeMs;

/** The end screen waits for the last impact and the last damage number. */
export const END_DELAY_MS = Math.max(FEEL.numberMs, fallMs + seenMs);

export interface GravePose {
  /** Pixels between the stone and the ground. */
  height: number;
  /** Size of the shadow under it, 0..1. */
  shadow: number;
  /** The stone is down and the enemy crushed. */
  landed: boolean;
  alpha: number;
  /** Strength of the screen flash, 0..1. */
  flash: number;
  done: boolean;
}

/** The gravestone `sinceMs` after the killing hit. */
export function gravePose(sinceMs: number): GravePose {
  const share = (ms: number, of: number): number => Math.min(1, Math.max(0, ms / of));
  // Squared: it gathers speed on the way down.
  const drop = share(sinceMs, fallMs) ** 2;
  const landed = sinceMs >= fallMs;
  return {
    height: dropPx * (1 - drop),
    shadow: share(sinceMs, fallMs),
    landed,
    alpha: 1 - share(sinceMs - fallMs - holdMs, fadeMs),
    flash: landed ? 1 - share(sinceMs - fallMs, flashMs) : 0,
    done: sinceMs >= DEATH_MS,
  };
}
