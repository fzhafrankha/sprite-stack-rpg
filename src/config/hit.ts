import { validateHit } from "./validate";

export interface HitDef {
  /** How long a hit actor can neither move nor act. A new hit starts it over. */
  freezeMs: number;
  /** Distance pushed straight away from the attacker, over the first knockbackMs of the freeze. */
  knockbackPx: number;
  knockbackMs: number;
  /** How long the lost health stays white after the latest hit. */
  chunkMs: number;
}

/** What a hit does to any actor. Freeze and knockback change fights, so they are not in FEEL. */
export const HIT: HitDef = validateHit({
  freezeMs: 100,
  knockbackPx: 8,
  knockbackMs: 100,
  chunkMs: 400,
});
