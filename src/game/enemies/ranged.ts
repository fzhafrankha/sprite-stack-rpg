import { COMBAT, SHOT_MODELS } from "../../config/enemies";
import { stand, toward } from "./common";
import type { Brain } from "./types";

/**
 * Slinger: keeps its distance, winds up where it stands, then throws one stone at where the hero is.
 * It only starts a throw with a clear line, so it never wastes a stone on a wall.
 */
export const ranged: Brain = (ctx, s) => {
  const { def, dist, dtMs, self, hero } = ctx;
  if (s.phase === "windup" || s.phase === "recover") {
    const timerMs = s.timerMs - dtMs;
    if (timerMs > 0) return stand({ ...s, timerMs });
    if (s.phase === "recover") return stand({ ...s, phase: "chase", timerMs: 0 });
    const angle = Math.atan2(hero.y - self.y, hero.x - self.x);
    const model = SHOT_MODELS[self.kind] ?? "rock";
    const shoot = [{ angle, speed: def.projectileSpeed, damage: def.damage, model, ...(def.inflicts && { status: def.inflicts }) }];
    return stand({ ...s, phase: "recover", timerMs: def.cooldownMs, n: 0 }, { shoot });
  }
  const dir = toward(ctx);
  if (dist < def.keepAwayPx && s.n < COMBAT.retreatMaxMs) {
    return { state: { ...s, n: s.n + dtMs }, out: { move: { x: -dir.x, y: -dir.y }, speedMul: 1 } };
  }
  if (dist <= def.attackRange) {
    const path = ctx.chase();
    // The path runs straight at the hero only when nothing stands in between.
    if (path.x * dir.x + path.y * dir.y > 0.999) return stand({ ...s, phase: "windup", timerMs: def.windupMs });
    return { state: s, out: { move: path, speedMul: 1 } };
  }
  return { state: s, out: { move: ctx.chase(), speedMul: 1 } };
};
