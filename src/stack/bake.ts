import type Phaser from "phaser";
import { ANGLE_STEPS, bakedSize, type StackModel } from "./math";

/** Pre-renders every rotation of a stack into one texture with frames 0..31 and returns its key. */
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
  const canvas = scene.textures.createCanvas(key, w * ANGLE_STEPS, h);
  if (!canvas) throw new Error(`Stack "${m.key}": cannot create texture "${key}"`);
  const ctx = canvas.context;
  ctx.imageSmoothingEnabled = false;

  // Rotate about a point that keeps unrotated texels on whole pixels (up to half a pixel off centre).
  const pivotX = Math.floor((w - m.frameW) / 2) + m.frameW / 2;
  const pivotY = h - w + Math.floor((w - m.frameH) / 2) + m.frameH / 2;

  for (let step = 0; step < ANGLE_STEPS; step++) {
    for (let i = 0; i < m.slices; i++) {
      ctx.save();
      ctx.translate(step * w + pivotX, pivotY - i);
      ctx.rotate((step * Math.PI * 2) / ANGLE_STEPS);
      ctx.drawImage(strip, i * m.frameW, 0, m.frameW, m.frameH, -m.frameW / 2, -m.frameH / 2, m.frameW, m.frameH);
      ctx.restore();
    }
    canvas.add(step, 0, step * w, 0, w, h);
  }
  canvas.refresh();
  return key;
}
