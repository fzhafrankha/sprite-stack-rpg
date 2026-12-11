import type { EnemyDef } from "../types/shared";

export type EnemyPhase = "chase" | "windup" | "recover";

export interface EnemyState {
  phase: EnemyPhase;
  timerMs: number;
}

export function stepEnemy(
  s: EnemyState,
  dist: number,
  def: EnemyDef,
  dtMs: number,
): { state: EnemyState; strike: boolean; move: boolean } {
  if (s.phase === "chase") {
    return dist <= def.attackRange
      ? { state: { phase: "windup", timerMs: def.windupMs }, strike: false, move: false }
      : { state: s, strike: false, move: true };
  }
  const timerMs = s.timerMs - dtMs;
  if (timerMs > 0) return { state: { phase: s.phase, timerMs }, strike: false, move: false };
  // A started windup always strikes; the caller checks whether the hit still reaches.
  return s.phase === "windup"
    ? { state: { phase: "recover", timerMs: def.cooldownMs }, strike: true, move: false }
    : { state: { phase: "chase", timerMs: 0 }, strike: false, move: false };
}
