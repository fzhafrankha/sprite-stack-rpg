export type CutsceneId = "kidnap1" | "kidnap2" | "kidnap3" | "toCastle" | "ending";
export type TrackId = "title" | "forest" | "boss" | "castle" | "ending";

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

/** `level` is an index 0..15: forest-01 .. forest-15, then 15 = the castle. */
export type Screen =
  | { kind: "title" }
  | { kind: "map" }
  | { kind: "shop"; back: Screen }
  | { kind: "settings"; back: Screen }
  | { kind: "level"; level: number }
  | { kind: "results"; level: number; result: LevelResult }
  | { kind: "dead"; level: number; result: LevelResult }
  | { kind: "cutscene"; id: CutsceneId; then: Screen }
  | { kind: "ending" };
