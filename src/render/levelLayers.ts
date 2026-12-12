import Phaser from "phaser";
import { BIOME_ART } from "../art/environment";
import { WORLD } from "../config/world";
import { FxManager } from "../fx/FxManager";
import { bakeChunks, edgeProps, fillRuns, plainKind, routeMask, scatterDecor, tileHash } from "../game/geometry";
import { isWalkableChar, TILE_SIZE } from "../game/levelMap";
import { ANGLE_STEPS, angleToStep, bakedSize } from "../stack/math";
import type { StackModel } from "../stack/math";
import { IMAGES, MODELS, type ModelName } from "../stack/models";
import type { BiomeArt, BiomeId, LevelMap } from "../types/level";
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
export const FRAME = { base: 0, flowers: 4, forest: 6, path: 8, cliffFace: 24, stairs: 26, bridge: 28, lip: 30 } as const;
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

/** What one tile of the baked ground is made of, bottom first. Plain grass and deep forest are stamped as runs instead (see fillRuns). */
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
  if (c === ",") return [{ key, frame: FRAME.flowers + (hash % 2) }];
  if (c === "S" || c === "s") return [base, { key, frame: across(FRAME.stairs) }];
  if (ROUTE.includes(c)) return [base, { key, frame: FRAME.path + routeMask(map, tx, ty) }];
  if (TRAIL.includes(c)) return [base, { key, frame: FRAME.path + routeMask(map, tx, ty), alpha: TRAIL_ALPHA }];
  return [base];
}

/** Tiles in a fill strip; a run is cut from it at a hashed offset, so a chunk's rows do not repeat each other. */
const STRIP_TILES = 64;
const MAX_RUN = CHUNK_PX / TILE_SIZE;

/**
 * A row of plain tiles (grass, or deep forest) in a canvas texture, with a share of variant frames mixed in.
 * A run of them is then one stamp of a cut of the strip. (Phaser's repeat reuses the first pattern it drew
 * for every later texture, so it cannot serve for two fills.)
 */
function fillStrip(scene: Phaser.Scene, ground: string, kind: "grass" | "forest"): string {
  const name = `${ground}-${kind}-strip`;
  if (scene.textures.exists(name)) return name;
  const canvas = scene.textures.createCanvas(name, STRIP_TILES * TILE_SIZE, TILE_SIZE);
  if (!canvas) return ground;
  const sheet = scene.textures.get(ground).getSourceImage() as CanvasImageSource;
  const base = kind === "grass" ? FRAME.base : FRAME.forest;
  const variants = kind === "grass" ? 3 : 1;
  for (let i = 0; i < STRIP_TILES; i++) {
    const hash = tileHash(i, 0, 7);
    const pick = (hash & 0xffff) / 0x10000 < WORLD.variantChance ? base + 1 + ((hash >>> 16) % variants) : base;
    const cut = scene.textures.getFrame(ground, pick);
    canvas.context.drawImage(sheet, cut.cutX, cut.cutY, cut.cutWidth, cut.cutHeight, i * TILE_SIZE, 0, TILE_SIZE, TILE_SIZE);
  }
  canvas.refresh();
  return name;
}

/** The cut of a strip that is `tiles` wide and starts `from` tiles in. */
function stripCut(scene: Phaser.Scene, strip: string, from: number, tiles: number): string {
  const name = `${from}:${tiles}`;
  const texture = scene.textures.get(strip);
  if (!texture.has(name)) texture.add(name, 0, from * TILE_SIZE, 0, tiles * TILE_SIZE, TILE_SIZE);
  return name;
}

/** Grass, route, trails, cliffs, chasm lips and decals, drawn into 512 px render textures. Returns the redraw. */
function bakeGround(scene: Phaser.Scene, map: LevelMap, art: BiomeArt): () => void {
  const [width, height] = [map.width * TILE_SIZE, map.height * TILE_SIZE];
  const decor = scatterDecor(map, map.def.decorSeed);
  const runs = fillRuns(map);
  const walkable = (tx: number, ty: number): boolean => isWalkableChar(map.tile(tx, ty));
  const onGround = (tx: number, ty: number): boolean => walkable(tx, ty) && !"Hh".includes(map.tile(tx, ty));
  const chunks = bakeChunks(width, height).map((c) => ({
    ...c,
    rt: scene.add.renderTexture(c.x, c.y, c.w, c.h).setOrigin(0, 0).setDepth(DEPTH.GROUND),
  }));
  const strips = { grass: fillStrip(scene, art.ground, "grass"), forest: fillStrip(scene, art.ground, "forest") };
  let stamps = 0;
  const paint = (): void => {
    const started = performance.now();
    stamps = 0;
    for (const { x: x0, y: y0, w, h, rt } of chunks) {
      const put = (key: string, frame: number | string, tx: number, ty: number, alpha = 1): void => {
        stamps++;
        rt.stamp(key, frame, tx * TILE_SIZE - x0, ty * TILE_SIZE - y0, { originX: 0, originY: 0, alpha });
      };
      const [tx0, ty0] = [x0 / TILE_SIZE, y0 / TILE_SIZE];
      const [tx1, ty1] = [Math.min(map.width, tx0 + w / TILE_SIZE), Math.min(map.height, ty0 + h / TILE_SIZE)];
      rt.clear();
      // A cliff face hangs from the tile above it and is two tiles tall, so the row two above this chunk can reach in.
      // It goes under the ground, so a chasm one tile deep does not show a long face.
      // Bridges get none: the chasm stays open under the planks.
      for (let ty = ty0 - 2; ty < ty1; ty++) {
        for (let tx = tx0; tx < tx1; tx++) {
          if (onGround(tx, ty) && map.tile(tx, ty + 1) === "~") put(art.cliff, tileHash(tx, ty, 1) % 3, tx, ty + 1);
        }
      }
      // Runs of bare grass and deep forest: one stamp each.
      for (const run of runs) {
        if (run.ty < ty0 || run.ty >= ty1 || run.tx + run.w <= tx0 || run.tx >= tx1) continue;
        const [from, to] = [Math.max(run.tx, tx0), Math.min(run.tx + run.w, tx1)];
        const strip = strips[run.kind];
        const offset = tileHash(from, run.ty, map.def.decorSeed) % (STRIP_TILES - MAX_RUN + 1);
        put(strip, stripCut(scene, strip, offset, to - from), from, run.ty);
      }
      for (let ty = ty0; ty < ty1; ty++) {
        for (let tx = tx0; tx < tx1; tx++) {
          if (!plainKind(map, tx, ty)) for (const { key, frame, alpha } of tileStamps(map, art, tx, ty)) put(key, frame, tx, ty, alpha);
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
    if (import.meta.env.DEV) {
      const ms = Math.round((performance.now() - started) * 10) / 10;
      console.debug(`bake ${map.def.id}: ${chunks.length} chunks, ${stamps} commands, ${ms} ms`);
      (globalThis as { __bake?: object }).__bake = { level: map.def.id, chunks: chunks.length, commands: stamps, ms };
    }
  };
  paint();
  return paint;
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
  /** Current alpha, so a frame only touches what is still fading. */
  alpha: number;
}

const contains = (c: Cover, x: number, y: number): boolean => x >= c.left && x <= c.right && y >= c.top && y <= c.bottom;

/** What stands on G: the shrine in the forest, the cage in the castle. */
const GOAL_MODEL: Record<BiomeId, ModelName> = { cursedForest: "shrine", castle: "cage" };

/** Sinks a gate into the ground: it moves down and is cut off at the front edge of its tile, so nothing shows below the ground. */
function sink(image: Phaser.GameObjects.Image, groundY: number, sunk: number, m: StackModel): void {
  const { w, h } = bakedSize(m);
  const drop = sunk * (m.slices + m.frameH);
  image.setVisible(sunk < 1).setY(groundY + drop);
  if (sunk <= 0) image.setCrop();
  else image.setCrop(0, 0, w, Math.max(1, h - w / 2 + m.frameH / 2 - drop));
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
  const rebake = bakeGround(scene, map, art);
  // A lost WebGL context empties every render texture and Phaser does not redraw them.
  const redraw = (): void => rebake();
  scene.game.renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, redraw);
  scene.events.on("wake", redraw);
  scene.events.once("shutdown", () => {
    scene.game.renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, redraw);
    scene.events.off("wake", redraw);
  });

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
    covers.push({ image, left: image.x - half, right: image.x + half, top: y - (m.slices - 1) - m.frameH / 2, bottom: y + m.frameH / 2, y, canopy: false, alpha: 1 });
  };
  // Trees and rocks are turned at random; castle pillars all face the same way, like a wall.
  const turn = (tx: number, ty: number): number => (map.def.biome === "castle" ? 0 : tileHash(tx, ty, 2) % ANGLE_STEPS);
  for (const { model, tx, ty } of edgeProps(map)) scenery(model, tx, ty, turn(tx, ty));
  for (const { model, tx, ty, angle = 0 } of map.def.props) scenery(model, tx, ty, angleToStep(angle));

  const gates: { image: Phaser.GameObjects.Image; tx: number; ty: number; y: number; sunk: number }[] = [];
  const chests: { image: Phaser.GameObjects.Image; spark: Phaser.GameObjects.Rectangle; open: boolean }[] = [];
  // Two managers: the beam may stand off screen and then is not redrawn; a chest effect always runs.
  const fx = new FxManager(scene);
  const beamFx = new FxManager(scene);
  const beams: Vec[] = [];
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const c = map.tile(tx, ty);
      if (c === "D" || c === "d") {
        const sunk = map.solid(tx, ty) ? 0 : 1;
        gates.push({ image: stack(art.gate, tx, ty).setVisible(sunk < 1), tx, ty, y: (ty + 0.5) * TILE_SIZE, sunk });
      } else if (c === "G") {
        // The castle's goal is the cage, with the one he came for inside; the forest's is the shrine and its beam.
        if (map.def.biome === "castle") {
          const girl = stack("beloved", tx, ty, angleToStep(Math.PI / 2));
          girl.setDepth(girl.depth - 0.01);
          stack(GOAL_MODEL[map.def.biome], tx, ty);
        } else {
          stack(GOAL_MODEL[map.def.biome], tx, ty);
          const at = { x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE };
          beams.push(at);
          beamFx.play("beam", at.x, at.y);
        }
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
        covers.push({ image, left: x, right: x + w, top: y, bottom: y + h, y, canopy: true, alpha: 1 });
      }
    }
  }

  let clock = 0;
  return {
    update(hero): void {
      for (const { sprite, factor, y } of backdrop) {
        sprite.tilePositionX = Math.round(cam.scrollX * factor);
        sprite.setY(Math.round(y - cam.scrollY * factor * WORLD.parallaxY));
      }
      const hy = hero.y - HEAD_PX;
      const fade = ((1 - WORLD.fadeAlpha) * scene.game.loop.delta) / WORLD.fadeMs;
      for (const c of covers) {
        const hides = c.canopy ? contains(c, hero.x, hy) || contains(c, hero.x, hero.y) : c.y > hero.y && contains(c, hero.x, hy);
        const goal = hides ? WORLD.fadeAlpha : 1;
        if (c.alpha === goal) continue;
        c.alpha = c.alpha < goal ? Math.min(goal, c.alpha + fade) : Math.max(goal, c.alpha - fade);
        c.image.setAlpha(c.alpha);
      }
    },
    step(dtMs): void {
      clock += dtMs;
      fx.update(dtMs);
      const view = cam.worldView;
      // The beam is 96x176: a margin of that size keeps it drawn while any of it can be seen.
      for (const b of beams) {
        if (b.x > view.x - 96 && b.x < view.right + 96 && b.y > view.y - 16 && b.y < view.bottom + 176) {
          beamFx.update(dtMs);
          break;
        }
      }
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
