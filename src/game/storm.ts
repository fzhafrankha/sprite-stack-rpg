import { STORM } from "../config/status";

export interface Gust {
  phase: "calm" | "warn" | "blow";
  /** Which way it blows along x. */
  dir: 1 | -1;
}

/** The sandstorm at `ms` of a level's battle clock. Pure, so the push and the streaks cannot drift apart. */
export function stormAt(ms: number): Gust {
  const { everyMs, warnMs, blowMs } = STORM;
  const since = ms % everyMs;
  const dir = Math.floor(ms / everyMs) % 2 === 0 ? 1 : -1;
  if (since >= everyMs - blowMs) return { phase: "blow", dir };
  return { phase: since >= everyMs - blowMs - warnMs ? "warn" : "calm", dir };
}
