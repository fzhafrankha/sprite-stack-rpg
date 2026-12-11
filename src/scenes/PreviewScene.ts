import Phaser from "phaser";
import { angleToStep, bakedSize } from "../stack/math";
import { MODELS, type ModelName } from "../stack/models";

/** Art review: game-size models next to an enlarged turntable. */
export class PreviewScene extends Phaser.Scene {
  private spinning: Phaser.GameObjects.Image[] = [];

  constructor() {
    super("preview");
  }

  create(): void {
    this.add.tileSprite(0, 0, 480, 270, "floor").setOrigin(0, 0).setDepth(-1);
    for (let x = 8; x < 480; x += 16) this.addModel("wall", x, 24, 0);
    this.spinning = [
      this.addModel("knight", 90, 160, 0).setScale(5),
      this.addModel("goblin", 220, 160, 0).setScale(5),
      this.addModel("sword", 330, 140, 0).setScale(4),
      this.addModel("wall", 420, 160, 0).setScale(3),
    ];
    // Real in-game size, in four facings.
    [0, 0.5, 1, 1.5].forEach((turn, i) => {
      this.addModel("knight", 60 + i * 30, 230, turn * Math.PI);
      this.addModel("goblin", 220 + i * 30, 230, turn * Math.PI);
    });
  }

  update(time: number): void {
    const step = angleToStep(time / 900);
    for (const image of this.spinning) image.setFrame(step);
  }

  private addModel(name: ModelName, x: number, y: number, rad: number): Phaser.GameObjects.Image {
    const m = MODELS[name];
    return this.add
      .image(x, y, `${name}-stack`, angleToStep(rad))
      .setOrigin(0.5, bakedSize(m).originY)
      .setDepth(y);
  }
}
