import { stepEnemy, type EnemyPhase } from "../enemyAi";
import type { Brain } from "./types";

/** Brute: walks up, then raises its fist: a circle on the ground fills for the whole windup and hurts what stands in it. */
export const slam: Brain = (ctx, s) => {
  const { def, self } = ctx;
  const { state, move } = stepEnemy({ phase: s.phase as EnemyPhase, timerMs: s.timerMs }, ctx.dist, def, ctx.dtMs);
  const raised = state.phase === "windup" && s.phase !== "windup";
  return {
    state: { ...s, ...state },
    out: {
      move: move ? ctx.chase() : null,
      speedMul: 1,
      ...(raised && {
        hazard: [{ shape: "circle" as const, x: self.x, y: self.y, radius: def.aoeRadius, angle: 0, length: 0, delayMs: def.windupMs, damage: def.damage }],
      }),
    },
  };
};
