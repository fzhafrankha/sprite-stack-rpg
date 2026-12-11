import type { Vec } from "../../types/shared";
import type { Brain, BrainCtx, BrainState } from "./types";

/** Unit direction from the enemy to the hero. */
export function toward({ self, hero, dist }: BrainCtx): Vec {
  return { x: (hero.x - self.x) / (dist || 1), y: (hero.y - self.y) / (dist || 1) };
}

/** A step in which the enemy does not walk. */
export function stand(state: BrainState, extra: object = {}): ReturnType<Brain> {
  return { state, out: { move: null, speedMul: 1, ...extra } };
}
