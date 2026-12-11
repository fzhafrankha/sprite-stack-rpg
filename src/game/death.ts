import { FEEL } from "../config/feel";

/** Length of the death animation, on the battle clock, so hit stop and pause hold it. */
export const DEATH_MS = FEEL.death.fallMs + FEEL.death.fadeMs;

/** The end screen waits for the last body and the last damage number. */
export const END_DELAY_MS = Math.max(FEEL.numberMs, DEATH_MS);

/** With `roomPx` of floor behind the body: how far it is pushed, then how much of the tip still fits. */
export function deathRoom(roomPx: number): { pushPx: number; tip: number } {
  const { knockPx, reachPx } = FEEL.death;
  const pushPx = Math.min(roomPx, knockPx);
  return { pushPx, tip: Math.min(1, (roomPx - pushPx) / reachPx) };
}

/** A dying body `sinceMs` after the killing hit: shares (0..1) of the push and the collapse, and opacity. */
export function deathPose(sinceMs: number): { travel: number; fall: number; alpha: number; done: boolean } {
  const { knockMs, fallMs, fadeMs } = FEEL.death;
  const share = (ms: number, of: number): number => Math.min(1, Math.max(0, ms / of));
  return {
    travel: 1 - (1 - share(sinceMs, knockMs)) ** 2,
    fall: share(sinceMs, fallMs) ** 2,
    alpha: 1 - share(sinceMs - fallMs, fadeMs),
    done: sinceMs >= DEATH_MS,
  };
}
