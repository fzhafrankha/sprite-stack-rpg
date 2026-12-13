import { BIOMES, biomeAt, firstLevelOf, LEVELS } from "../data/levels";
import type { CutsceneId, FlowEvent, Screen, TrackId } from "../types/flow";
import type { SaveData } from "../types/shared";

/** Index of the castle, the last level. */
export const LAST_LEVEL = LEVELS.length - 1;

/** True until the first level has been cleared: the story starts with its opening scene. */
export function isNewGame(save: SaveData): boolean {
  const { progress } = save;
  return progress.cleared.length === 0 && progress.unlocked <= 1 && !progress.finished;
}

/**
 * The scene shown after winning level `n` (0-based), before its results: the next biome's intro after a biome's last
 * level, otherwise one of its own biome's kidnap scenes, if it has any. A biome's first level shows the second of its scenes.
 */
export function kidnapAfter(n: number): CutsceneId | undefined {
  const biome = biomeAt(n);
  const ahead = n + 1 < LEVELS.length ? biomeAt(n + 1) : null;
  if (ahead && ahead !== biome && ahead.intro) return ahead.intro;
  return biome.kidnaps[(n - firstLevelOf(biome) + 1) % biome.kidnaps.length];
}

/** The screen after `e` happens on `s`. Pure; a level that is still locked is never entered. */
export function next(s: Screen, e: FlowEvent, save: SaveData): Screen {
  const open = (level: number): boolean => level >= 0 && level <= LAST_LEVEL && level < save.progress.unlocked;
  switch (e.type) {
    case "play":
      return isNewGame(save) ? { kind: "cutscene", id: "opening", then: { kind: "map" } } : { kind: "map" };
    case "pick":
      return open(e.level) ? { kind: "level", level: e.level } : s;
    case "won": {
      if (s.kind !== "level") return s;
      const results: Screen = { kind: "results", level: s.level, result: e.result };
      // The story plays once, on the first clear; replays go straight to the results.
      if (!e.result.firstClear) return results;
      if (s.level === LAST_LEVEL) return { kind: "cutscene", id: "ending", then: { kind: "ending" } };
      const id = kidnapAfter(s.level);
      return id ? { kind: "cutscene", id, then: results } : results;
    }
    case "died":
      return s.kind === "level" ? { kind: "dead", level: s.level, result: e.result } : s;
    case "next":
      return s.kind === "results" && open(s.level + 1) ? { kind: "level", level: s.level + 1 } : { kind: "map" };
    case "retry":
      return s.kind === "dead" || s.kind === "results" ? { kind: "level", level: s.level } : s;
    case "shop":
      return { kind: "shop", back: s };
    case "settings":
      return { kind: "settings", back: s };
    case "back":
      if (s.kind === "shop" || s.kind === "settings") return s.back;
      return s.kind === "title" ? s : s.kind === "map" ? { kind: "title" } : { kind: "map" };
    case "done":
      if (s.kind === "cutscene") return s.then;
      return s.kind === "ending" ? { kind: "title" } : s;
  }
}

/** The music for a screen; null keeps whatever is playing. */
export function trackFor(s: Screen): TrackId | null {
  switch (s.kind) {
    case "level":
      // The boss track is LevelScene's: it starts when the boss arena locks.
      return biomeAt(s.level).track;
    case "cutscene":
      // A biome's intro already plays the music of the place it leads to.
      return s.id === "ending" ? "ending" : (BIOMES.find((b) => b.intro === s.id)?.track ?? null);
    case "ending":
      return "ending";
    case "shop":
    case "settings":
      return trackFor(s.back) ?? "title";
    default:
      return "title";
  }
}
