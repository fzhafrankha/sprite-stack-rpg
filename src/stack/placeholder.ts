import type Phaser from "phaser";

/**
 * Stands in for an art file that is missing or the wrong size: a strip of `slices` frames of w x h,
 * frames numbered left to right. Each frame is an inset block, so a stack of them reads as a box.
 */
export function placeholderStrip(scene: Phaser.Scene, key: string, w: number, h: number, slices: number): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const texture = scene.textures.createCanvas(key, w * slices, h);
  if (!texture) return;
  const ctx = texture.context;
  // A colour per key, so neighbouring placeholders can be told apart.
  const hue = [...key].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 7);
  for (let i = 0; i < slices; i++) {
    ctx.fillStyle = `hsl(${hue} 55% ${25 + (45 * i) / Math.max(1, slices - 1)}%)`;
    ctx.fillRect(i * w + 2, 2, Math.max(1, w - 4), Math.max(1, h - 4));
    texture.add(i, 0, i * w, 0, w, h);
  }
  texture.refresh();
}
