import type Phaser from "phaser";
import { zoneTiles } from "../game/geometry";
import { graspZones, handsAt, type HandsPhase } from "../game/hands";
import { TILE_SIZE } from "../game/levelMap";
import { DEPTH } from "../render/depth";
import type { Vec } from "../types/shared";
import type { ZoneDef } from "../types/status";

/** Frames of the `hands` sheet. */
const WARN = 0;
const REACH = 1;
const GRIP = 2;

export interface Hands {
  /** clockMs: the battle's, so pause and hit stop hold them. playing false takes them all down. */
  update(clockMs: number, hero: Vec, rooted: boolean, playing: boolean): void;
}

/**
 * The grasping hands of every grasp zone, above the crypt's dark: still marks while they warn, reaching while
 * they grip, and a closed hand on a caught hero. Images are made once; a zone is only touched when it changes.
 */
export function createHands(scene: Phaser.Scene, zones: readonly ZoneDef[]): Hands {
  const make = (x: number, y: number, frame: number): Phaser.GameObjects.Image =>
    scene.add.image(x, y, "hands", frame).setDepth(DEPTH.TELEGRAPH).setVisible(false);
  const groups = graspZones(zones).map((zone) => ({
    phase: "idle" as HandsPhase,
    images: zoneTiles([zone]).map(({ tx, ty }) => make((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, WARN)),
  }));
  const grip = make(0, 0, GRIP);
  return {
    update(clockMs: number, hero: Vec, rooted: boolean, playing: boolean): void {
      for (let i = 0; i < groups.length; i++) {
        const group = groups[i]!;
        const phase = playing ? handsAt(clockMs, i) : "idle";
        if (phase === group.phase) continue;
        group.phase = phase;
        for (const image of group.images) image.setVisible(phase !== "idle").setFrame(phase === "grab" ? REACH : WARN);
      }
      grip.setVisible(playing && rooted);
      if (playing && rooted) grip.setPosition(hero.x, hero.y);
    },
  };
}
