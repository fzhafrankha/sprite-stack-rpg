import { validateHit } from "./validate";

export interface HitDef {
  /** How long the whole game stands still after a hit lands. Hits in one step share one stop. */
  stopMs: number;
  /** Distance pushed straight away from the attacker, over knockbackMs; it overrides the target's own movement. */
  knockbackPx: number;
  knockbackMs: number;
  /** How long the lost health stays white after the latest hit. */
  chunkMs: number;
}

/** What a landed hit does. Hit stop and knockback change fights, so they are not in FEEL. */
export const HIT: HitDef = validateHit({
  stopMs: 70,
  knockbackPx: 20,
  knockbackMs: 100,
  chunkMs: 400,
});
