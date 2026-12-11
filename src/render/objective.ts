import type Phaser from "phaser";
import { WORLD } from "../config/world";
import type { Vec } from "../types/shared";
import { DEPTH } from "./depth";

/** Where the arrow sits when the target is off screen: on the border of the view inset by `margin`, aimed at the target. */
export function edgeArrow(target: Vec, view: { w: number; h: number }, margin: number): Vec & { angle: number } {
  const [cx, cy] = [view.w / 2, view.h / 2];
  const [dx, dy] = [target.x - cx, target.y - cy];
  // A zero offset divides to Infinity, so the other axis decides; the target is never at the exact centre here.
  const reach = Math.min((cx - margin) / Math.abs(dx), (cy - margin) / Math.abs(dy));
  return { x: cx + dx * reach, y: cy + dy * reach, angle: Math.atan2(dy, dx) };
}

/** Whether a screen point is inside the view inset by `margin`. */
export const onScreen = (p: Vec, view: { w: number; h: number }, margin: number): boolean =>
  p.x >= margin && p.x <= view.w - margin && p.y >= margin && p.y <= view.h - margin;

const SIZE = 6;

/** Arrow at the screen edge towards the objective, or a bouncing marker above it when it is on screen. */
export class ObjectiveMarker {
  private readonly shape: Phaser.GameObjects.Graphics;
  /** Time the marker has been shown for, so the bounce stands still while the game is paused. */
  private clock = 0;
  private readonly screen: Vec = { x: 0, y: 0 };
  private readonly view = { w: 0, h: 0 };

  constructor(
    scene: Phaser.Scene,
    /** Reduced motion: the marker stands still. */
    private readonly reduced: () => boolean = () => false,
  ) {
    this.shape = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.OVERLAY);
  }

  /** target is null while locked in an arena or when there is nothing to point at. dtMs is 0 while paused. */
  update(target: Vec | null, cam: Phaser.Cameras.Scene2D.Camera, dtMs = 0): void {
    const g = this.shape.clear();
    if (!target) return;
    this.clock += dtMs;
    const { view, screen } = this;
    [view.w, view.h] = [cam.width, cam.height];
    [screen.x, screen.y] = [target.x - cam.scrollX, target.y - cam.scrollY];
    if (onScreen(screen, view, WORLD.arrowMarginPx)) {
      const bounce = this.reduced() ? 0 : Math.abs(Math.sin((this.clock / WORLD.bounceMs) * Math.PI)) * WORLD.markerBounce;
      this.arrow(g, Math.round(screen.x), Math.round(screen.y - 14 - bounce), Math.PI / 2);
    } else {
      const { x, y, angle } = edgeArrow(screen, view, WORLD.arrowMarginPx);
      this.arrow(g, Math.round(x), Math.round(y), angle);
    }
  }

  /** A triangle with its tip at (x, y) + SIZE along `angle`, on a dark outline so it reads on any ground. */
  private arrow(g: Phaser.GameObjects.Graphics, x: number, y: number, angle: number): void {
    const point = (along: number, across: number): [number, number] => [
      x + Math.cos(angle) * along - Math.sin(angle) * across,
      y + Math.sin(angle) * along + Math.cos(angle) * across,
    ];
    for (const [grow, color] of [[1.5, WORLD.markerOutline], [0, WORLD.markerColor]] as const) {
      const [a, b, c] = [point(SIZE + grow, 0), point(-SIZE - grow, SIZE + grow), point(-SIZE - grow, -SIZE - grow)];
      g.fillStyle(color).fillTriangle(a[0], a[1], b[0], b[1], c[0], c[1]);
    }
  }
}

/** The line the HUD shows: what to do now. */
export function objectiveText(f: { locked: boolean; cleared: boolean; biome: "cursedForest" | "castle" }): string {
  if (f.locked) return "Defeat all enemies";
  if (!f.cleared) return "Find the way";
  return f.biome === "castle" ? "Reach the cage" : "Reach the shrine";
}
