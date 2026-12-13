import { HANDS } from "../config/status";
import type { ZoneDef } from "../types/status";

export type HandsPhase = "idle" | "warn" | "grab";

/**
 * What the hands of grasp zone number `zone` do at `ms` of a level's battle clock. Pure, so the telegraph and the
 * root cannot drift apart. A grab whose warning would have started before the level did is skipped.
 */
export function handsAt(ms: number, zone = 0): HandsPhase {
  const { everyMs, warnMs, grabMs, staggerMs } = HANDS;
  const into = ((ms + zone * staggerMs) % everyMs) - (everyMs - grabMs - warnMs);
  if (into < 0 || into > ms) return "idle";
  return into < warnMs ? "warn" : "grab";
}

/** The zones the hands come out of, in the order that numbers them for handsAt: the grip and its picture share it. */
export const graspZones = (zones: readonly ZoneDef[]): ZoneDef[] => zones.filter((z) => z.kind === "grasp");
