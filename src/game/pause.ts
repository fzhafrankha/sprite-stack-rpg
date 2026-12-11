export function isPaused(f: { user: boolean; hidden: boolean; portrait: boolean }): boolean {
  return f.user || f.hidden || f.portrait;
}
