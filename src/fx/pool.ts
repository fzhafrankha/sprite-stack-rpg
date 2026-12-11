export const MAX_FX = 12;

/**
 * Adds item to live. If that pushed the list past max, removes and returns the oldest entry that
 * `keep` does not protect (the oldest of all if it protects every one), so the caller can free it.
 */
export function admit<T>(live: T[], item: T, max: number, keep?: (entry: T) => boolean): T | null {
  live.push(item);
  if (live.length <= max) return null;
  const oldest = keep ? live.findIndex((entry) => !keep(entry)) : 0;
  return live.splice(Math.max(0, oldest), 1)[0] ?? null;
}
