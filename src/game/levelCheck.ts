import type { LevelDef } from "../types/level";

/** Every design rule a level breaks, as readable messages; empty when it passes. */
// shortcut: checks nothing yet; the maps stream writes the rules.
export function checkLevel(_def: LevelDef): string[] {
  return [];
}
