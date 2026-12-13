import type Phaser from "phaser";
import { FEEL } from "../config/feel";
import { STATUS } from "../config/status";
import { TILE_SIZE } from "../game/levelMap";
import { DEPTH } from "../render/depth";
import type { Vec } from "../types/shared";
import type { ZoneDef } from "../types/status";

/** The `darkness` picture is clear out to this radius. */
const CLEAR_PX = 40;

export function viewRadiusPx(meter: number): number {
  const { minRadiusPx, maxRadiusPx } = STATUS.dark;
  return maxRadiusPx + (minRadiusPx - maxRadiusPx) * meter;
}

export interface Darkness {
  /** meter: HeroStatus.darkness, 0..1. */
  update(hero: Vec, meter: number): void;
}

/**
 * The crypt's dark: one picture round the hero, so it stays cheap on a phone, plus a still glow on each
 * lantern zone above it. Nothing here pulses or blinks, so there is nothing for the settings to switch off.
 * The scene owns the images and takes them down with it.
 */
export function createDarkness(scene: Phaser.Scene, zones: readonly ZoneDef[]): Darkness {
  const image = scene.add.image(0, 0, "darkness").setDepth(DEPTH.DARK).setVisible(false);
  const { color, alpha, padPx } = FEEL.lanternGlow;
  const glow = scene.add.graphics().setDepth(DEPTH.DARK + 0.5).setBlendMode("ADD").fillStyle(color, alpha);
  for (const { kind, x, y, w, h } of zones) {
    if (kind === "lantern") glow.fillCircle((x + w / 2) * TILE_SIZE, (y + h / 2) * TILE_SIZE, (Math.max(w, h) * TILE_SIZE) / 2 + padPx);
  }
  return {
    update(hero: Vec, meter: number): void {
      image.setVisible(meter > 0);
      if (meter > 0) image.setPosition(hero.x, hero.y).setScale(viewRadiusPx(meter) / CLEAR_PX);
    },
  };
}
