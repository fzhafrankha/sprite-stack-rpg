import Phaser from "phaser";
import { bakeStack } from "../stack/bake";
import { MODELS } from "../stack/models";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    for (const m of Object.values(MODELS)) this.load.image(m.key, `art/${m.key}.png`);
    this.load.image("floor", "art/floor.png");
  }

  create(): void {
    for (const m of Object.values(MODELS)) bakeStack(this, m);
    this.scene.start("preview");
  }
}
