import { stepEnemy, type EnemyPhase } from "../enemyAi";
import type { Behavior } from "../../types/shared";
import type { Brain } from "./types";

/** Chase, wind up, strike, recover: the grunt. */
const melee: Brain = (ctx, s) => {
  const { state, strike, move } = stepEnemy(
    { phase: s.phase as EnemyPhase, timerMs: s.timerMs },
    ctx.dist,
    ctx.def,
    ctx.dtMs,
  );
  return {
    state: { ...s, ...state },
    out: {
      move: move ? ctx.chase() : null,
      speedMul: 1,
      ...(strike && { strike: { reach: ctx.def.attackRange, damage: ctx.def.damage } }),
    },
  };
};

// shortcut: every behaviour fights like a grunt until the combat stream writes its brain.
export const BRAINS: Record<Behavior, Brain> = {
  melee,
  ranged: melee,
  slam: melee,
  lunge: melee,
  goblinKing: melee,
  monsterLord: melee,
};
