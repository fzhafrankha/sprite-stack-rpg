import { COMBAT } from "../../config/enemies";
import { toward } from "./common";
import type { Brain, BrainState } from "./types";

/** The windup starts this much inside the dash's full length, so a hero who stands still is surely reached. */
const SLACK_PX = 1;

const to = (s: BrainState, phase: string, timerMs: number): BrainState => ({ ...s, phase, timerMs });

/**
 * Runner: fast. Close enough, it crouches (the windup), then dashes the way it was facing when the windup
 * ended, hits what it reaches and runs back. The dash direction is kept in n, in thousandths of a radian.
 */
export const lunge: Brain = (ctx, s) => {
  const { def, dist, dtMs, self, hero } = ctx;
  const reach = def.attackRange;
  const dashPx = (def.lungeSpeed * COMBAT.lungeMs) / 1000;
  if (s.phase === "windup") {
    const timerMs = s.timerMs - dtMs;
    if (timerMs > 0) return { state: { ...s, timerMs }, out: { move: null, speedMul: 1 } };
    const angle = Math.atan2(hero.y - self.y, hero.x - self.x);
    return { state: { ...to(s, "lunge", COMBAT.lungeMs), n: Math.round(angle * 1000) }, out: { move: null, speedMul: 1 } };
  }
  if (s.phase === "lunge") {
    const angle = s.n / 1000;
    const hit = dist <= reach;
    // The timer runs out one step before the dash is over: that step only looks at where the last move landed.
    const over = s.timerMs <= 0;
    const state = hit || over ? to(s, "recover", def.cooldownMs) : { ...s, timerMs: s.timerMs - dtMs };
    return {
      state,
      out: {
        move: over ? null : { x: Math.cos(angle), y: Math.sin(angle) },
        speedMul: def.lungeSpeed / def.speed,
        ...(hit && { strike: { reach, damage: def.damage } }),
      },
    };
  }
  if (s.phase === "recover") {
    const timerMs = s.timerMs - dtMs;
    const dir = toward(ctx);
    return { state: timerMs > 0 ? { ...s, timerMs } : to(s, "chase", 0), out: { move: { x: -dir.x, y: -dir.y }, speedMul: 1 } };
  }
  const path = ctx.chase();
  const dir = toward(ctx);
  // The windup starts only with a clear line: the path runs straight at the hero only when nothing stands between.
  if (dist <= reach + dashPx - SLACK_PX && path.x * dir.x + path.y * dir.y > 0.999) {
    return { state: to(s, "windup", def.windupMs), out: { move: null, speedMul: 1 } };
  }
  return { state: s, out: { move: path, speedMul: 1 } };
};
