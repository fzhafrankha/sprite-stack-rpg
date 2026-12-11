import type Phaser from "phaser";
import { WORLD } from "../config/world";
import { TILE_SIZE } from "../game/levelMap";
import type { LevelMap, Rect } from "../types/level";
import type { Vec } from "../types/shared";

/** The scroll that centres `target` in the view without showing anything outside `bounds` (pixels). */
export function cameraScroll(target: Vec, bounds: Rect, view: { w: number; h: number }): Vec {
  const axis = (at: number, start: number, size: number, span: number): number =>
    size <= span ? start + size / 2 - span / 2 : Math.min(Math.max(at - span / 2, start), start + size - span);
  return { x: axis(target.x, bounds.x, bounds.w, view.w), y: axis(target.y, bounds.y, bounds.h, view.h) };
}

/**
 * Follows the hero; while an arena is locked it eases to the arena's middle. An arena fits the view, so
 * showing the arena whole only needs the view kept inside the map.
 */
export class LevelCamera {
  private at: Vec | null = null;
  private easing = false;
  private lockedBefore: number | null = null;

  constructor(
    private readonly camera: Phaser.Cameras.Scene2D.Camera,
    private readonly map: LevelMap,
    /** Reduced motion: the view jumps instead of easing. */
    private readonly reduced: () => boolean,
  ) {}

  update(hero: Vec, locked: number | null, dtMs: number): void {
    const { map, camera } = this;
    const arena = locked === null ? null : map.arenas[locked]!.rect;
    const bounds = { x: 0, y: 0, w: map.width * TILE_SIZE, h: map.height * TILE_SIZE };
    const focus = arena ? { x: (arena.x + arena.w / 2) * TILE_SIZE, y: (arena.y + arena.h / 2) * TILE_SIZE } : hero;
    const goal = cameraScroll(focus, bounds, { w: camera.width, h: camera.height });
    if (locked !== this.lockedBefore) this.easing = true;
    this.lockedBefore = locked;
    const from = this.at;
    if (!from || this.reduced() || !this.easing) this.at = goal;
    else {
      // Frame-rate independent: cameraLerp is the share per 60 Hz frame.
      const share = 1 - (1 - WORLD.cameraLerp) ** (dtMs / (1000 / 60));
      const next = { x: from.x + (goal.x - from.x) * share, y: from.y + (goal.y - from.y) * share };
      this.easing = Math.hypot(goal.x - next.x, goal.y - next.y) > 1;
      this.at = this.easing ? next : goal;
    }
    camera.setScroll(Math.round(this.at.x), Math.round(this.at.y));
  }
}
