import { stepEnemy, type EnemyPhase } from "../enemyAi";
import type { Behavior } from "../../types/shared";
import { boss } from "./boss";
import { lunge } from "./lunge";
import { ranged } from "./ranged";
import { slam } from "./slam";
import type { Brain } from "./types";

export { hpFloor } from "./boss";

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

export const BRAINS: Record<Behavior, Brain> = {
  melee,
  ranged,
  slam,
  lunge,
  goblinKing: boss,
  monsterLord: boss,
};
