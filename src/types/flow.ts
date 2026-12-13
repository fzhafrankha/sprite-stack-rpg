import type { BiomeId } from "./level";

export type CutsceneId =
  | "opening"
  | "kidnap1"
  | "kidnap2"
  | "kidnap3"
  | "peaksKidnap1"
  | "peaksKidnap2"
  | "peaksKidnap3"
  | "desertKidnap1"
  | "desertKidnap2"
  | "desertKidnap3"
  | "toPeaks"
  | "cryptKidnap1"
  | "cryptKidnap2"
  | "cryptKidnap3"
  | "toDesert"
  | "toCrypt"
  | "toCastle"
  | "ending";
export type TrackId = "title" | "forest" | "peaks" | "desert" | "crypt" | "boss" | "castle" | "ending";

export interface LevelResult {
  coins: number;
  chests: number;
  chestsTotal: number;
  timeMs: number;
  firstClear: boolean;
}

export type FlowEvent =
  | { type: "play" }
  | { type: "pick"; level: number }
  | { type: "won"; result: LevelResult }
  | { type: "died"; result: LevelResult }
  | { type: "next" }
  | { type: "retry" }
  | { type: "shop" }
  | { type: "settings" }
  | { type: "back" }
  | { type: "done" };

/** `level` is an index into LEVELS: every biome's levels in play order, the castle last. */
export type Screen =
  | { kind: "title" }
  /** biome: the page shown; left out, the page of the newest open level. */
  | { kind: "map"; biome?: BiomeId }
  | { kind: "shop"; back: Screen }
  | { kind: "settings"; back: Screen }
  | { kind: "level"; level: number }
  | { kind: "results"; level: number; result: LevelResult }
  | { kind: "dead"; level: number; result: LevelResult }
  | { kind: "cutscene"; id: CutsceneId; then: Screen }
  | { kind: "ending" };
