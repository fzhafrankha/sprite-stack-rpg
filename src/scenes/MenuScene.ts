import Phaser from "phaser";
import { BIOME_ART } from "../art/environment";
import { DEPTH } from "../render/depth";
import type { App } from "../types/app";
import type { Screen } from "../types/flow";

/** Pixels per second the nearest backdrop layer drifts; the others follow their factor. */
const DRIFT = 12;

/** The picture behind every HTML screen: the forest backdrop drifting, or the level map. */
export class MenuScene extends Phaser.Scene {
  private screen: Screen = { kind: "title" };
  private layers: { sprite: Phaser.GameObjects.TileSprite; factor: number }[] = [];

  constructor(private readonly app: App) {
    super("menu");
  }

  init(data: { screen: Screen }): void {
    this.screen = data.screen;
  }

  create(): void {
    const { width, height } = this.scale;
    const art = BIOME_ART.cursedForest;
    this.cameras.main.setBackgroundColor(art.fog);
    this.layers = art.parallax.map(({ key, factor, y }) => ({
      sprite: this.add.tileSprite(0, y, width, height - y, key, 0).setOrigin(0, 0).setDepth(DEPTH.BACKDROP),
      factor,
    }));
    if (this.screen.kind === "map") this.add.image(0, 0, "mapForest", 0).setOrigin(0, 0);
  }

  override update(_time: number, delta: number): void {
    if (this.app.save.settings.reducedMotion) return;
    for (const { sprite, factor } of this.layers) sprite.tilePositionX += (DRIFT * factor * delta) / 1000;
  }
}
