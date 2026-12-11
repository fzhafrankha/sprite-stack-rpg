/** Height of the single hop a hit actor makes, `sinceMs` after the hit. */
export function hopHeight(sinceMs: number, peakPx: number, durationMs: number): number {
  const u = sinceMs / durationMs;
  return u > 0 && u < 1 ? 4 * peakPx * u * (1 - u) : 0;
}
