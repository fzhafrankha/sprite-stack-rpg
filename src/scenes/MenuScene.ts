import Phaser from "phaser";
import { BIOME_ART, MAP_PAGES } from "../art/environment";
import { mapPage } from "../ui/mapScreen";
import { DEPTH } from "../render/depth";
import type { App } from "../types/app";
import type { Screen } from "../types/flow";
import type { BiomeId } from "../types/level";

/** Pixels per second the nearest backdrop layer drifts; the others follow their factor. */
const DRIFT = 12;

export interface ParallaxLayer {
  sprite: Phaser.GameObjects.TileSprite;
  factor: number;
}

/** The biome's backdrop, back to front, with its fog colour behind it. */
export function addBackdrop(scene: Phaser.Scene, biome: BiomeId): ParallaxLayer[] {
  const { width, height } = scene.scale;
  const art = BIOME_ART[biome];
  scene.cameras.main.setBackgroundColor(art.fog);
  return art.parallax.map(({ key, factor, y }) => ({
    sprite: scene.add.tileSprite(0, y, width, height - y, key, 0).setOrigin(0, 0).setDepth(DEPTH.BACKDROP),
    factor,
  }));
}

/** The picture behind every HTML screen: a backdrop drifting (the castle's for the ending), or the level map. */
export class MenuScene extends Phaser.Scene {
  private screen: Screen = { kind: "title" };
  private layers: ParallaxLayer[] = [];

  constructor(private readonly app: App) {
    super("menu");
  }

  init(data: { screen: Screen }): void {
    this.screen = data.screen;
  }

  create(): void {
    this.layers = addBackdrop(this, this.screen.kind === "ending" ? "castle" : "cursedForest");
    if (this.screen.kind === "map") this.add.image(0, 0, MAP_PAGES[mapPage(this.screen, this.app.save).id].image, 0).setOrigin(0, 0);
  }

  override update(_time: number, delta: number): void {
    if (this.app.save.settings.reducedMotion) return;
    for (const { sprite, factor } of this.layers) sprite.tilePositionX += (DRIFT * factor * delta) / 1000;
  }
}
