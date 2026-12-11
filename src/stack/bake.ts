import type Phaser from "phaser";
import { ANGLE_STEPS, bakedSize, poseCount, type StackModel } from "./math";

/**
 * Pre-renders every rotation of a stack into one texture and returns its key. Frames are
 * pose * ANGLE_STEPS + angle step: one row per pose, so the width stays within GPU limits.
 */
export function bakeStack(scene: Phaser.Scene, m: StackModel): string {
  const key = `${m.key}-stack`;
  if (scene.textures.exists(key)) return key;

  const strip = scene.textures.get(m.key).getSourceImage() as HTMLImageElement;
  const stripW = m.frameW * m.slices;
  // A missing texture resolves to Phaser's placeholder, so the size check also catches it.
  if (strip.width !== stripW || strip.height !== m.frameH) {
    throw new Error(`Stack "${m.key}": expected ${stripW}x${m.frameH}, got ${strip.width}x${strip.height}`);
  }

  const { w, h } = bakedSize(m);
  const canvas = scene.textures.createCanvas(key, w * ANGLE_STEPS, h * poseCount(m));
  if (!canvas) throw new Error(`Stack "${m.key}": cannot create texture "${key}"`);
  const ctx = canvas.context;
  ctx.imageSmoothingEnabled = false;

  // Rotate about a point that keeps unrotated texels on whole pixels (up to half a pixel off centre).
  const pivotX = Math.floor((w - m.frameW) / 2) + m.frameW / 2;
  const pivotY = h - w + Math.floor((w - m.frameH) / 2) + m.frameH / 2;

  const { frameW, frameH, legs } = m;
  /** Draws part of a slice, moved dx texels along the model's forward axis. */
  const draw = (i: number, x: number, y: number, width: number, height: number, dx = 0): void =>
    ctx.drawImage(strip, i * frameW + x, y, width, height, x + dx - frameW / 2, y - frameH / 2, width, height);

  for (let pose = 0; pose < poseCount(m); pose++) {
    for (let step = 0; step < ANGLE_STEPS; step++) {
      for (let i = 0; i < m.slices; i++) {
        ctx.save();
        ctx.translate(step * w + pivotX, pose * h + pivotY - i);
        ctx.rotate((step * Math.PI * 2) / ANGLE_STEPS);
        if (pose && legs && i < legs.slices) {
          const { fromX, stridePx } = legs;
          const forward = pose === 1 ? stridePx : -stridePx;
          draw(i, fromX, 0, frameW - fromX, frameH / 2, forward);
          draw(i, fromX, frameH / 2, frameW - fromX, frameH / 2, -forward);
          // Drawn last, so a cape stays in front of the leg that swings back into it.
          if (fromX) draw(i, 0, 0, fromX, frameH);
        } else draw(i, 0, 0, frameW, frameH);
        ctx.restore();
      }
      canvas.add(pose * ANGLE_STEPS + step, 0, step * w, pose * h, w, h);
    }
  }
  canvas.refresh();
  return key;
}
