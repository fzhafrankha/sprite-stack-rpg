import type { SwordEffect } from "../types/shared";

/** Burn and poison on one enemy: time left of each, and time gathered towards its next tick. */
export interface Ailments {
  left: { burn: number; poison: number };
  since: { burn: number; poison: number };
}

export const noAilments = (): Ailments => ({ left: { burn: 0, poison: 0 }, since: { burn: 0, poison: 0 } });

/**
 * Puts a sword's or a skill's status on an enemy (slow stays on the enemy's slowUntil).
 * shortcut: no-op stub from the contract phase, filled in by the combat stream.
 */
export function inflict(_on: Ailments, _effect: SwordEffect): void {}

/**
 * Advances an enemy's burn and poison by dtMs; returns the damage dealt (ENEMY_STATUS numbers).
 * shortcut: stub returning 0, filled in by the combat stream.
 */
export function tickAilments(_on: Ailments, _dtMs: number): number {
  return 0;
}
