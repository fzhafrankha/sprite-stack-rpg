import Phaser from "phaser";
import { bakeStack } from "../stack/bake";
import { IMAGES, MODELS } from "../stack/models";
import { placeholderStrip } from "../stack/placeholder";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    for (const m of Object.values(MODELS)) this.load.image(m.key, `art/${m.key}.png`);
    for (const i of Object.values(IMAGES)) {
      this.load.spritesheet(i.key, `art/${i.key}.png`, { frameWidth: i.frameW, frameHeight: i.frameH });
    }
    this.load.image("floor", "art/floor.png");
  }

  create(): void {
    // Art that is missing or the wrong size gets a stand-in, so a half-finished art set still runs.
    for (const m of Object.values(MODELS)) {
      if (!this.fits(m.key, m.frameW * m.slices, m.frameH)) placeholderStrip(this, m.key, m.frameW, m.frameH, m.slices);
      bakeStack(this, m);
    }
    for (const i of Object.values(IMAGES)) {
      const frames = (i.w / i.frameW) * (i.h / i.frameH);
      if (!this.fits(i.key, i.w, i.h)) placeholderStrip(this, i.key, i.frameW, i.frameH, frames);
    }
    this.scene.start(new URLSearchParams(window.location.search).has("gallery") ? "gallery" : "level");
  }

  private fits(key: string, w: number, h: number): boolean {
    if (this.textures.exists(key)) {
      const image = this.textures.get(key).getSourceImage();
      if (image.width === w && image.height === h) return true;
    }
    console.warn(`Art "${key}" is missing or not ${w}x${h}; using a placeholder`);
    return false;
  }
}
