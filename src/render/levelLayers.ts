import type Phaser from "phaser";
import { BIOME_ART } from "../art/environment";
import { isWalkableChar, MAIN_ROUTE, SIDE_ROUTE, TILE_SIZE } from "../game/levelMap";
import { bakedSize } from "../stack/math";
import { MODELS, type ModelName } from "../stack/models";
import type { LevelMap } from "../types/level";
import type { Vec } from "../types/shared";
import { DEPTH } from "./depth";

export interface LevelLayers {
  /** Once a frame, with the hero's feet. */
  update(hero: Vec): void;
}

// shortcut: flat colours stand in for the baked ground, trail and cliff art; the world stream replaces them.
const ROUTE_COLOR = 0x8a6a44;
const TRAIL_ALPHA = 0.45;
const FOREST_COLOR = 0x10201a;

/** Everything of the level that is not a unit: ground, route, trees and rocks, gates, chests, shrine, props. */
export function buildLayers(scene: Phaser.Scene, map: LevelMap): LevelLayers {
  const art = BIOME_ART[map.def.biome];
  const width = map.width * TILE_SIZE;
  const height = map.height * TILE_SIZE;
  scene.cameras.main.setBackgroundColor(art.fog);
  scene.add.tileSprite(0, 0, width, height, art.ground, 0).setOrigin(0, 0).setDepth(DEPTH.GROUND);

  const paint = scene.add.graphics().setDepth(DEPTH.DECAL);
  const model = (name: ModelName, tx: number, ty: number): Phaser.GameObjects.Image => {
    const x = (tx + 0.5) * TILE_SIZE;
    const y = (ty + 0.5) * TILE_SIZE;
    return scene.add.image(x, y, `${name}-stack`, 0).setOrigin(0.5, bakedSize(MODELS[name]).originY).setDepth(y);
  };
  const nextToWalkable = (tx: number, ty: number): boolean =>
    [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => isWalkableChar(map.tile(tx + dx, ty + dy))));

  const gates: { image: Phaser.GameObjects.Image; tx: number; ty: number }[] = [];
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const c = map.tile(tx, ty);
      const [x, y] = [tx * TILE_SIZE, ty * TILE_SIZE];
      if (c === "~") paint.fillStyle(art.fog).fillRect(x, y, TILE_SIZE, TILE_SIZE);
      else if (MAIN_ROUTE.includes(c)) paint.fillStyle(ROUTE_COLOR).fillRect(x, y, TILE_SIZE, TILE_SIZE);
      else if (SIDE_ROUTE.includes(c)) paint.fillStyle(ROUTE_COLOR, TRAIL_ALPHA).fillRect(x, y, TILE_SIZE, TILE_SIZE);
      else if ((c === "#" || c === "o") && !nextToWalkable(tx, ty)) {
        // Deep forest is never seen from the side, so a flat fill is enough.
        paint.fillStyle(FOREST_COLOR).fillRect(x, y, TILE_SIZE, TILE_SIZE);
      } else if (c === "#") model(art.trees[(tx * 7 + ty * 13) % art.trees.length]!, tx, ty);
      else if (c === "o") model(art.boulder, tx, ty);

      if (c === "D" || c === "d") gates.push({ image: model(art.gate, tx, ty).setVisible(false), tx, ty });
      else if (c === "C") model("chest", tx, ty);
      else if (c === "G") model("shrine", tx, ty);
    }
  }
  for (const prop of map.def.props) model(prop.model, prop.tx, prop.ty);

  return {
    update(): void {
      for (const gate of gates) gate.image.setVisible(map.solid(gate.tx, gate.ty));
    },
  };
}
