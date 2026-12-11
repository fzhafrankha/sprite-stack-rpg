/** Longest frame step the simulation accepts, so a hidden tab does not jump ahead on return. */
export const MAX_FRAME_MS = 1000 / 30;

export function clampDelta(ms: number): number {
  return Math.min(ms, MAX_FRAME_MS);
}
