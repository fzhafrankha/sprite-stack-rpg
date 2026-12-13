import type Phaser from "phaser";
import { zoneTiles } from "../game/geometry";
import { TILE_SIZE } from "../game/levelMap";
import type { LevelMap } from "../types/level";
import type { ZoneKind } from "../types/status";
import { DEPTH } from "./depth";

/** Frame of the `zones` sheet for each kind. */
export const ZONE_FRAMES: Record<ZoneKind, number> = { cursedPool: 0, icePatch: 1, campfire: 2, brazierFire: 3, quicksand: 4, oasis: 5, shade: 6, grasp: 8, lantern: 7 };

/** How solid each mark is, the edge drawn around the zone's exact rect, and whether that edge stays visible in the dark. */
const LOOK: Record<ZoneKind, { alpha: number; edge: number; aboveDark?: boolean }> = {
  cursedPool: { alpha: 0.85, edge: 0x1a1423 },
  icePatch: { alpha: 0.8, edge: 0xffffff },
  campfire: { alpha: 1, edge: 0xd9703f },
  brazierFire: { alpha: 0.9, edge: 0xd9433b },
  quicksand: { alpha: 0.9, edge: 0x6b3f2a },
  oasis: { alpha: 1, edge: 0x3b7dd8 },
  shade: { alpha: 0.8, edge: 0x1a1423 },
  grasp: { alpha: 0.85, edge: 0x94b0c2, aboveDark: true },
  lantern: { alpha: 1, edge: 0xffcd75, aboveDark: true },
};

/**
 * Marks every zone of the level on the ground, so each is seen before it is stepped in.
 * Still images made once: nothing here runs per frame.
 */
export function drawZones(scene: Phaser.Scene, map: LevelMap): void {
  const zones = map.def.zones ?? [];
  for (const { kind, tx, ty } of zoneTiles(zones)) {
    scene.add
      .image(tx * TILE_SIZE, ty * TILE_SIZE, "zones", ZONE_FRAMES[kind])
      .setOrigin(0, 0)
      .setAlpha(LOOK[kind].alpha)
      .setDepth(DEPTH.DECAL);
  }
  if (zones.length === 0) return;
  const low = scene.add.graphics().setDepth(DEPTH.DECAL + 1);
  const high = scene.add.graphics().setDepth(DEPTH.TELEGRAPH);
  for (const { kind, x, y, w, h } of zones) {
    const edges = LOOK[kind].aboveDark ? high : low;
    edges.lineStyle(1, LOOK[kind].edge, 1).strokeRect(x * TILE_SIZE + 0.5, y * TILE_SIZE + 0.5, w * TILE_SIZE - 1, h * TILE_SIZE - 1);
  }
}
