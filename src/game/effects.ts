import { ENEMY_STATUS } from "../config/status";
import type { SwordEffect } from "../types/shared";

/** Burn and poison on one enemy: time left of each, and time gathered towards its next tick. */
export interface Ailments {
  left: { burn: number; poison: number };
  since: { burn: number; poison: number };
}

export const noAilments = (): Ailments => ({ left: { burn: 0, poison: 0 }, since: { burn: 0, poison: 0 } });

/** Puts a sword's or a skill's burn or poison on an enemy, for at most capMs (slow stays on the enemy's slowUntil). */
export function inflict(on: Ailments, { status, ms }: SwordEffect, capMs = Infinity): void {
  if (status === "slow") return;
  // A refreshed dose keeps its rhythm, or a fast attacker would never let it tick.
  if (on.left[status] <= 0) on.since[status] = 0;
  on.left[status] = Math.max(on.left[status], Math.min(ms, capMs));
}

/** Advances an enemy's burn and poison by dtMs; returns the damage due (ENEMY_STATUS numbers). */
export function tickAilments(on: Ailments, dtMs: number): number {
  let damage = 0;
  for (const id of ["burn", "poison"] as const) {
    if (on.left[id] <= 0) continue;
    const { tickMs, damage: dealt } = ENEMY_STATUS[id];
    on.since[id] += Math.min(dtMs, on.left[id]);
    on.left[id] -= dtMs;
    if (on.since[id] < tickMs) continue;
    on.since[id] -= tickMs;
    damage += dealt;
  }
  return damage;
}
