export const MAX_FX = 12;

/** Adds item to live and returns the oldest entry if that pushed the list past max, so the caller can free it. */
export function admit<T>(live: T[], item: T, max: number): T | null {
  live.push(item);
  return live.length > max ? (live.shift() ?? null) : null;
}
