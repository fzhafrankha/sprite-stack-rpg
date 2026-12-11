import type Phaser from "phaser";
import { BIOME_ART } from "../art/environment";
import { WORLD } from "../config/world";
import { FxManager } from "../fx/FxManager";
import { edgeProps, routeMask, scatterDecor, tileHash } from "../game/geometry";
import { isWalkableChar, TILE_SIZE } from "../game/levelMap";
import { ANGLE_STEPS, angleToStep, bakedSize } from "../stack/math";
import type { StackModel } from "../stack/math";
import { IMAGES, MODELS, type ModelName } from "../stack/models";
import type { BiomeArt, LevelMap } from "../types/level";
import type { Vec } from "../types/shared";
import { DEPTH } from "./depth";

export interface LevelLayers {
  /** Every frame, with the hero's feet: backdrop parallax and the fade of whatever hides the hero. */
  update(hero: Vec): void;
  /** Every frame the level is running (not paused, not in a hit stop): gates, twinkle, effects. */
  step(dtMs: number): void;
  /** Swaps a chest for its opened model, once. */
  chestOpened(index: number): void;
}

/** First frame of each kind of tile in the ground atlas (see ENVIRONMENT_IMAGES). */
const FRAME = { base: 0, flowers: 4, forest: 6, path: 8, cliffFace: 24, stairs: 26, bridge: 28, lip: 30 } as const;
const CHUNK_PX = 512;
const TRAIL_ALPHA = 0.45;
const ROUTE = "=PGD";
const TRAIL = "-dC";
/** The hero's head, above its feet. */
const HEAD_PX = MODELS.knight.slices - 1;

interface Stamp {
  key: string;
  frame: number;
  alpha?: number;
}

const near = (tile: (tx: number, ty: number) => string, tx: number, ty: number, pick: (c: string) => boolean): boolean =>
  [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => pick(tile(tx + dx, ty + dy))));

/** What one tile of the baked ground is made of, bottom first. */
function tileStamps(map: LevelMap, art: BiomeArt, tx: number, ty: number): Stamp[] {
  const c = map.tile(tx, ty);
  const hash = tileHash(tx, ty, map.def.decorSeed);
  const key = art.ground;
  const base = { key, frame: FRAME.base + (hash % 4) };
  const open = (dx: number, dy: number): boolean => isWalkableChar(map.tile(tx + dx, ty + dy));
  // Bridges and stairs run along the axis where their neighbours are.
  const across = (first: number): number => first + ((open(0, -1) || open(0, 1)) && !(open(-1, 0) || open(1, 0)) ? 1 : 0);
  if (c === "~") return [];
  if (c === "H" || c === "h") return [{ key, frame: across(FRAME.bridge) }];
  if (c === "%") return [{ key, frame: FRAME.cliffFace + (hash % 2) }];
  if (c === "#" || c === "o") {
    // Only the edge of a forest is ever seen from the side; its inside is a flat fill.
    return near(map.tile, tx, ty, (n) => isWalkableChar(n)) ? [base] : [{ key, frame: FRAME.forest + (hash % 2) }];
  }
  if (c === ",") return [{ key, frame: FRAME.flowers + (hash % 2) }];
  if (c === "S" || c === "s") return [base, { key, frame: across(FRAME.stairs) }];
  if (ROUTE.includes(c)) return [base, { key, frame: FRAME.path + routeMask(map, tx, ty) }];
  if (TRAIL.includes(c)) return [base, { key, frame: FRAME.path + routeMask(map, tx, ty), alpha: TRAIL_ALPHA }];
  return [base];
}

/** Grass, route, trails, cliffs, chasm lips and decals, drawn once into 512 px render textures. */
function bakeGround(scene: Phaser.Scene, map: LevelMap, art: BiomeArt): void {
  const [width, height] = [map.width * TILE_SIZE, map.height * TILE_SIZE];
  const decor = scatterDecor(map, map.def.decorSeed);
  const perChunk = CHUNK_PX / TILE_SIZE;
  const walkable = (tx: number, ty: number): boolean => isWalkableChar(map.tile(tx, ty));
  const onGround = (tx: number, ty: number): boolean => walkable(tx, ty) && !"Hh".includes(map.tile(tx, ty));
  for (let y0 = 0; y0 < height; y0 += CHUNK_PX) {
    for (let x0 = 0; x0 < width; x0 += CHUNK_PX) {
      const rt = scene.add
        .renderTexture(x0, y0, Math.min(CHUNK_PX, width - x0), Math.min(CHUNK_PX, height - y0))
        .setOrigin(0, 0)
        .setDepth(DEPTH.GROUND);
      const put = (key: string, frame: number, tx: number, ty: number, alpha = 1): void => {
        rt.stamp(key, frame, tx * TILE_SIZE - x0, ty * TILE_SIZE - y0, { originX: 0, originY: 0, alpha });
      };
      const [tx0, ty0] = [x0 / TILE_SIZE, y0 / TILE_SIZE];
      const [tx1, ty1] = [Math.min(map.width, tx0 + perChunk), Math.min(map.height, ty0 + perChunk)];
      // Cliff faces hang two tiles into the chasm, so rows above the chunk can reach into it. Ground goes on top.
      for (let ty = ty0 - 2; ty < ty1; ty++) {
        for (let tx = tx0; tx < tx1; tx++) {
          if (onGround(tx, ty) && map.tile(tx, ty + 1) === "~") put(art.cliff, tileHash(tx, ty, 1) % 3, tx, ty + 1);
        }
      }
      for (let ty = ty0; ty < ty1; ty++) {
        for (let tx = tx0; tx < tx1; tx++) {
          for (const { key, frame, alpha } of tileStamps(map, art, tx, ty)) put(key, frame, tx, ty, alpha);
          // The lip sits on the ground tile: its south edge above a chasm, its north edge below one.
          if (onGround(tx, ty) && map.tile(tx, ty + 1) === "~") put(art.ground, FRAME.lip, tx, ty);
          else if (onGround(tx, ty) && map.tile(tx, ty - 1) === "~") put(art.ground, FRAME.lip + 1, tx, ty);
        }
      }
      for (const { tx, ty, frame } of decor) {
        if (tx >= tx0 && tx < tx1 && ty >= ty0 && ty < ty1) put("decals", frame, tx, ty);
      }
      rt.render();
    }
  }
}

/** Something drawn above the hero that fades while it covers the hero. */
interface Cover {
  image: Phaser.GameObjects.Image;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Ground y; a stacked prop only covers the hero when it stands south of it. */
  y: number;
  canopy: boolean;
}

/** Sinks a gate into the ground: it moves down and is cut off at the front edge of its tile, so nothing shows below the ground. */
function sink(image: Phaser.GameObjects.Image, groundY: number, sunk: number, m: StackModel): void {
  const { w, h } = bakedSize(m);
  const drop = sunk * (m.slices + m.frameH);
  image.setVisible(sunk < 1).setY(groundY + drop);
  if (sunk <= 0) image.setCrop();
  else image.setCrop(0, 0, w, h - w / 2 + m.frameH / 2 - drop);
}

/** Everything of the level that is not a unit: backdrop, ground, trees and rocks, gates, chests, shrine, props, canopy. */
export function buildLayers(scene: Phaser.Scene, map: LevelMap, opened: readonly number[] = []): LevelLayers {
  const art = BIOME_ART[map.def.biome];
  const cam = scene.cameras.main;
  cam.setBackgroundColor(art.fog);

  const backdrop = art.parallax.map(({ key, factor, y }, i) => {
    const height = scene.textures.getFrame(key, 0).height;
    const sprite = scene.add
      .tileSprite(0, y, cam.width, height, key, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.BACKDROP + i / 10);
    return { sprite, factor, y };
  });
  bakeGround(scene, map, art);

  const covers: Cover[] = [];
  const stack = (name: ModelName, tx: number, ty: number, frame = 0): Phaser.GameObjects.Image => {
    const y = (ty + 0.5) * TILE_SIZE;
    return scene.add
      .image((tx + 0.5) * TILE_SIZE, y, `${name}-stack`, frame)
      .setOrigin(0.5, bakedSize(MODELS[name]).originY)
      .setDepth(y);
  };
  /** A stacked prop that can hide the hero, so it is remembered for the fade. */
  const scenery = (name: ModelName, tx: number, ty: number, frame: number): void => {
    const image = stack(name, tx, ty, frame);
    const m = MODELS[name];
    const half = bakedSize(m).w / 2;
    const y = image.y;
    covers.push({ image, left: image.x - half, right: image.x + half, top: y - (m.slices - 1) - m.frameH / 2, bottom: y + m.frameH / 2, y, canopy: false });
  };
  for (const { model, tx, ty } of edgeProps(map)) scenery(model, tx, ty, tileHash(tx, ty, 2) % ANGLE_STEPS);
  for (const { model, tx, ty, angle = 0 } of map.def.props) scenery(model, tx, ty, angleToStep(angle));

  const gates: { image: Phaser.GameObjects.Image; tx: number; ty: number; y: number; sunk: number }[] = [];
  const chests: { image: Phaser.GameObjects.Image; spark: Phaser.GameObjects.Rectangle; open: boolean }[] = [];
  const fx = new FxManager(scene);
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const c = map.tile(tx, ty);
      if (c === "D" || c === "d") {
        const sunk = map.solid(tx, ty) ? 0 : 1;
        gates.push({ image: stack(art.gate, tx, ty).setVisible(sunk < 1), tx, ty, y: (ty + 0.5) * TILE_SIZE, sunk });
      } else if (c === "G") {
        stack("shrine", tx, ty);
        fx.play("beam", (tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE);
      }
    }
  }
  map.chests.forEach((at, index) => {
    const [tx, ty] = [Math.floor(at.x / TILE_SIZE), Math.floor(at.y / TILE_SIZE)];
    const open = opened.includes(index);
    const spark = scene.add.rectangle(at.x + 3, at.y - 12, 2, 2, 0xffffff).setDepth(at.y + 1).setVisible(!open);
    chests.push({ image: stack(open ? "chestOpen" : "chest", tx, ty), spark, open });
  });

  for (const rect of map.def.canopy) {
    const { frameW: cw, frameH: ch } = IMAGES.canopy;
    const [rx, ry, rw, rh] = [rect.x * TILE_SIZE, rect.y * TILE_SIZE, rect.w * TILE_SIZE, rect.h * TILE_SIZE];
    for (let y = ry; y < ry + rh; y += ch) {
      for (let x = rx; x < rx + rw; x += cw) {
        const [w, h] = [Math.min(cw, rx + rw - x), Math.min(ch, ry + rh - y)];
        const image = scene.add
          .image(x, y, "canopy", tileHash(x, y, 3) % 3)
          .setOrigin(0, 0)
          .setDepth(DEPTH.CANOPY)
          .setCrop(0, 0, w, h);
        covers.push({ image, left: x, right: x + w, top: y, bottom: y + h, y, canopy: true });
      }
    }
  }

  const alphas = new Map<Cover, number>();
  let clock = 0;
  return {
    update(hero): void {
      for (const { sprite, factor, y } of backdrop) {
        sprite.tilePositionX = Math.round(cam.scrollX * factor);
        sprite.setY(Math.round(y - cam.scrollY * factor * WORLD.parallaxY));
      }
      const [hx, hy] = [hero.x, hero.y - HEAD_PX];
      const inside = (c: Cover, x: number, y: number): boolean => x >= c.left && x <= c.right && y >= c.top && y <= c.bottom;
      const fade = ((1 - WORLD.fadeAlpha) * scene.game.loop.delta) / WORLD.fadeMs;
      for (const c of covers) {
        const hides = c.canopy ? inside(c, hx, hy) || inside(c, hero.x, hero.y) : c.y > hero.y && inside(c, hx, hy);
        const now = alphas.get(c) ?? 1;
        const goal = hides ? WORLD.fadeAlpha : 1;
        if (now === goal) continue;
        const next = now < goal ? Math.min(goal, now + fade) : Math.max(goal, now - fade);
        alphas.set(c, next);
        c.image.setAlpha(next);
      }
    },
    step(dtMs): void {
      clock += dtMs;
      fx.update(dtMs);
      for (const gate of gates) {
        const goal = map.solid(gate.tx, gate.ty) ? 0 : 1;
        if (gate.sunk === goal) continue;
        const travel = dtMs / WORLD.gateMs;
        gate.sunk = gate.sunk < goal ? Math.min(goal, gate.sunk + travel) : Math.max(goal, gate.sunk - travel);
        sink(gate.image, gate.y, gate.sunk, MODELS[art.gate]);
      }
      for (const chest of chests) {
        if (!chest.open) chest.spark.setAlpha(Math.max(0, Math.sin((clock / WORLD.sparkleMs) * Math.PI * 2)) ** 3);
      }
    },
    chestOpened(index): void {
      const chest = chests[index];
      if (!chest || chest.open) return;
      chest.open = true;
      chest.image.setTexture("chestOpen-stack", 0);
      chest.spark.setVisible(false);
      fx.play("chest", chest.image.x, chest.image.y);
    },
  };
}
