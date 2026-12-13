import type Phaser from "phaser";
import type { Settings } from "../types/shared";
import type { WeatherId } from "../types/status";

export interface Weather {
  update(dtMs: number): void;
  destroy(): void;
}

/**
 * The biome's weather over a level, screen-fixed above the world. It reads the settings every frame, so the
 * flash and reducedMotion choices apply at once. shortcut: a stub that draws nothing; the combat stream fills it in.
 */
export function createWeather(_scene: Phaser.Scene, _id: WeatherId | null, _settings: () => Settings): Weather {
  return { update: () => {}, destroy: () => {} };
}
