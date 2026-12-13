import type Phaser from "phaser";
import type { LevelMap } from "../types/level";
import type { ZoneKind } from "../types/status";

/** Frame of the `zones` sheet for each kind. */
export const ZONE_FRAMES: Record<ZoneKind, number> = { cursedPool: 0, icePatch: 1, campfire: 2, brazierFire: 3 };

/**
 * Marks every zone of the level on the ground, so each is seen before it is stepped in.
 * shortcut: a stub that draws nothing; the environment art stream fills it in.
 */
export function drawZones(_scene: Phaser.Scene, _map: LevelMap): void {}
