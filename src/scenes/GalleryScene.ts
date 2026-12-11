import Phaser from "phaser";
import { ANGLE_STEPS, bakedSize } from "../stack/math";
import { IMAGES, MODELS } from "../stack/models";

/** Model cell width, thumbnail size and turning speed of the art check page. */
const CELL = 36;
const THUMB = { w: 56, h: 32 };
const TURN_MS = 120;

/** `?gallery`: every stack model turning, then every image shrunk to a thumbnail, for art review. */
export class GalleryScene extends Phaser.Scene {
  private turning: Phaser.GameObjects.Image[] = [];

  constructor() {
    super("gallery");
  }

  create(): void {
    const label = { fontFamily: "monospace", fontSize: "6px", color: "#f4f4f4" };
    const perRow = Math.floor(this.scale.width / CELL);
    this.turning = Object.values(MODELS).map((m, i) => {
      const x = (i % perRow) * CELL + CELL / 2;
      const y = Math.floor(i / perRow) * (CELL + 8) + CELL;
      this.add.text(x, y + 4, m.key, label).setOrigin(0.5, 0);
      return this.add.image(x, y, `${m.key}-stack`, 0).setOrigin(0.5, bakedSize(m).originY);
    });
    const top = Math.ceil(this.turning.length / perRow) * (CELL + 8) + CELL;
    const across = Math.floor(this.scale.width / (THUMB.w + 4));
    Object.values(IMAGES).forEach((img, i) => {
      const x = (i % across) * (THUMB.w + 4) + 2;
      const y = top + Math.floor(i / across) * (THUMB.h + 10);
      const scale = Math.min(THUMB.w / img.w, THUMB.h / img.h);
      // The whole sheet, not one frame, so every frame can be checked.
      this.add.image(x, y, img.key, "__BASE").setOrigin(0, 0).setScale(scale);
      this.add.text(x, y + img.h * scale + 1, img.key, label);
    });
  }

  override update(time: number): void {
    const step = Math.floor(time / TURN_MS) % ANGLE_STEPS;
    for (const image of this.turning) image.setFrame(step);
  }
}
