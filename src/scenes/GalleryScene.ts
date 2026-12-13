import Phaser from "phaser";
import { ANGLE_STEPS, bakedSize } from "../stack/math";
import { IMAGES, MODELS } from "../stack/models";
import type { StackModel } from "../stack/math";

/** Model cell width, thumbnail size and turning speed of the art check page. */
const CELL = 36;
const THUMB = { w: 56, h: 32 };
const TURN_MS = 120;
/** Heroes and swords that must stay apart at game size, shown on forest ground and on snow. */
const ON_GROUND = [MODELS.knight, MODELS.warden, MODELS.flameDancer, MODELS.paladin, MODELS.stormCaller, MODELS.sword, MODELS.swordThorn, MODELS.swordKings, MODELS.swordEmber, MODELS.swordFrost, MODELS.swordVenom];
const GROUNDS = [IMAGES.ground, IMAGES.peaksGround];

/** `?gallery`: every stack model turning, then every image shrunk to a thumbnail, for art review. */
export class GalleryScene extends Phaser.Scene {
  private turning: Phaser.GameObjects.Image[] = [];

  constructor() {
    super("gallery");
  }

  create(): void {
    const label = { fontFamily: "monospace", fontSize: "6px", color: "#f4f4f4" };
    const perRow = Math.floor(this.scale.width / CELL);
    const model = (m: StackModel, x: number, y: number): Phaser.GameObjects.Image =>
      this.add.image(x, y, `${m.key}-stack`, 0).setOrigin(0.5, bakedSize(m).originY);
    const backed = GROUNDS.flatMap((ground, row) => {
      this.add.tileSprite(0, row * CELL, ON_GROUND.length * CELL, CELL, ground.key, 0).setOrigin(0, 0);
      return ON_GROUND.map((m, i) => model(m, i * CELL + CELL / 2, (row + 1) * CELL - 8));
    });
    // Every icon at its real size.
    const iconsPerRow = Math.floor(this.scale.width / 20);
    const icons = IMAGES.icons.w / IMAGES.icons.frameW;
    const iconsTop = GROUNDS.length * CELL + 2;
    for (let i = 0; i < icons; i++) this.add.image((i % iconsPerRow) * 20, iconsTop + Math.floor(i / iconsPerRow) * 20, IMAGES.icons.key, i).setOrigin(0, 0);
    const modelsTop = iconsTop + Math.ceil(icons / iconsPerRow) * 20;
    const all = Object.values(MODELS).map((m, i) => {
      const x = (i % perRow) * CELL + CELL / 2;
      const y = Math.floor(i / perRow) * (CELL + 8) + CELL + modelsTop;
      this.add.text(x, y + 4, m.key, label).setOrigin(0.5, 0);
      return model(m, x, y);
    });
    this.turning = [...backed, ...all];
    const top = Math.ceil(all.length / perRow) * (CELL + 8) + CELL + modelsTop;
    const across = Math.floor(this.scale.width / (THUMB.w + 4));
    Object.values(IMAGES).forEach((img, i) => {
      const x = (i % across) * (THUMB.w + 4) + 2;
      const y = top + Math.floor(i / across) * (THUMB.h + 10);
      const scale = Math.min(THUMB.w / img.w, THUMB.h / img.h);
      // The whole sheet, not one frame, so every frame can be checked.
      this.add.image(x, y, img.key, "__BASE").setOrigin(0, 0).setScale(scale);
      this.add.text(x, y + img.h * scale + 1, img.key, label);
    });
    // The page is taller than the game: the arrow keys scroll it.
    this.input.keyboard?.on("keydown-DOWN", () => (this.cameras.main.scrollY += CELL));
    this.input.keyboard?.on("keydown-UP", () => (this.cameras.main.scrollY = Math.max(0, this.cameras.main.scrollY - CELL)));
  }

  override update(time: number): void {
    const step = Math.floor(time / TURN_MS) % ANGLE_STEPS;
    for (const image of this.turning) image.setFrame(step);
  }
}
