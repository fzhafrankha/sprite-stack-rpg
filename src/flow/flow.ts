import type { FlowEvent, Screen } from "../types/flow";
import type { SaveData } from "../types/shared";

/** Index of the castle, the last level. */
const LAST_LEVEL = 15;

/** The screen after `e` happens on `s`. Pure; a level that is still locked is never entered. */
// shortcut: no cutscenes or ending yet; the flow stream adds the story between levels.
export function next(s: Screen, e: FlowEvent, save: SaveData): Screen {
  const open = (level: number): boolean => level >= 0 && level <= LAST_LEVEL && level < save.progress.unlocked;
  switch (e.type) {
    case "play":
      return { kind: "map" };
    case "pick":
      return open(e.level) ? { kind: "level", level: e.level } : s;
    case "won":
      return s.kind === "level" ? { kind: "results", level: s.level, result: e.result } : s;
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
      return s.kind === "map" ? { kind: "title" } : { kind: "map" };
    case "done":
      if (s.kind === "cutscene") return s.then;
      return s.kind === "ending" ? { kind: "title" } : s;
  }
}
