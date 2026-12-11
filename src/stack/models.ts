import type { StackModel } from "./math";

export type ModelName = "knight" | "goblin" | "sword" | "wall" | "gravestone";

/** Every stack source in public/art; each model faces +x at angle 0. */
export const MODELS: Record<ModelName, StackModel> = {
  knight: { key: "knight", frameW: 16, frameH: 16, slices: 20, legs: { slices: 5, fromX: 5, stridePx: 2 } },
  goblin: { key: "goblin", frameW: 16, frameH: 16, slices: 14, legs: { slices: 4, fromX: 0, stridePx: 2 } },
  sword: { key: "sword", frameW: 16, frameH: 16, slices: 2 },
  wall: { key: "wall", frameW: 16, frameH: 16, slices: 10 },
  gravestone: { key: "gravestone", frameW: 16, frameH: 16, slices: 18 },
};
