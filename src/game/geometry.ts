import { BIOME_ART } from "../art/environment";
import { WORLD } from "../config/world";
import { IMAGES, type ModelName } from "../stack/models";
import type { LevelMap, Rect } from "../types/level";
import type { ZoneDef, ZoneKind } from "../types/status";
import { isWalkableChar, MAIN_ROUTE, SIDE_ROUTE } from "./levelMap";
import type { Grid } from "./path";

type Tiles = Pick<LevelMap, "width" | "height" | "tile">;

/** A well-mixed 32-bit number for a tile and a seed; the same inputs always give the same number. */
export function tileHash(tx: number, ty: number, seed: number): number {
  let h = (seed ^ Math.imul(tx, 0x27d4eb2d) ^ Math.imul(ty, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

const AROUND = [-1, 0, 1] as const;
const nextToOpen = (touches: (tx: number, ty: number) => boolean, tx: number, ty: number): boolean =>
  AROUND.some((dy) => AROUND.some((dx) => touches(tx + dx, ty + dy)));

/**
 * The solid tiles that touch open ground (diagonals too), merged into few rects, outer ring of the map
 * included. Rows first, then equal runs on consecutive rows. Deep forest never gets a body.
 */
export function solidRects(grid: Grid): Rect[] {
  const open = (tx: number, ty: number): boolean => !grid.solid(tx, ty);
  const rects: Rect[] = [];
  let above = new Map<string, Rect>();
  for (let ty = -1; ty <= grid.height; ty++) {
    const row = new Map<string, Rect>();
    let run: Rect | null = null;
    for (let tx = -1; tx <= grid.width + 1; tx++) {
      const edge = tx <= grid.width && grid.solid(tx, ty) && nextToOpen(open, tx, ty);
      if (edge && run) run.w++;
      else if (edge) run = { x: tx, y: ty, w: 1, h: 1 };
      if (run && !edge) {
        const key = `${run.x},${run.w}`;
        const taller = above.get(key);
        if (taller) taller.h++;
        else rects.push(run);
        row.set(key, taller ?? run);
        run = null;
      }
    }
    above = row;
  }
  return rects;
}

const MAIN = new Set(MAIN_ROUTE);
const TRAIL = new Set(SIDE_ROUTE);
const AXES = [
  [0, -1, 1],
  [1, 0, 2],
  [0, 1, 4],
  [-1, 0, 8],
] as const;

/**
 * Which sides of a route tile continue the route: N 1, E 2, S 4, W 8. A main-route tile follows main-route
 * neighbours; a trail tile follows both, so a trail meets the road but the road shows no stub.
 */
export function routeMask(map: Pick<LevelMap, "tile">, tx: number, ty: number): number {
  const here = map.tile(tx, ty);
  const joins = (c: string): boolean => MAIN.has(c) || (TRAIL.has(here) && TRAIL.has(c));
  return AXES.reduce((mask, [dx, dy, bit]) => (joins(map.tile(tx + dx, ty + dy)) ? mask | bit : mask), 0);
}

/** Small scenery on bare ground: frames of the decals sheet. Never on a route, trail, spawn, wall or chasm. */
export function scatterDecor(map: Tiles & Partial<Pick<LevelMap, "def">>, seed: number): { tx: number; ty: number; frame: number }[] {
  const { frameW, frameH, w, h } = IMAGES.decals;
  const sheet = Array.from({ length: (w / frameW) * (h / frameH) }, (_, frame) => frame);
  const frames = BIOME_ART[map.def?.biome ?? "cursedForest"].decals ?? sheet;
  const out: { tx: number; ty: number; frame: number }[] = [];
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      if (!".,".includes(map.tile(tx, ty))) continue;
      const hash = tileHash(tx, ty, seed);
      if ((hash & 0xffff) / 0x10000 < WORLD.decorChance) out.push({ tx, ty, frame: frames[(hash >>> 16) % frames.length]! });
    }
  }
  return out;
}

/** Every tile a level's zones cover, zone by zone, rows first. */
export function zoneTiles(zones: readonly ZoneDef[]): { kind: ZoneKind; tx: number; ty: number }[] {
  return zones.flatMap(({ kind, x, y, w, h }) =>
    Array.from({ length: w * h }, (_, i) => ({ kind, tx: x + (i % w), ty: y + Math.floor(i / w) })),
  );
}

/** The walls and rocks that border open ground, as the models drawn on them. Trees are picked by tile hash. */
export function edgeProps(map: Tiles & Partial<Pick<LevelMap, "def">>): { model: ModelName; tx: number; ty: number }[] {
  const art = BIOME_ART[map.def?.biome ?? "cursedForest"];
  const walkable = (tx: number, ty: number): boolean => isWalkableChar(map.tile(tx, ty));
  const out: { model: ModelName; tx: number; ty: number }[] = [];
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const c = map.tile(tx, ty);
      if ((c !== "#" && c !== "o") || !nextToOpen(walkable, tx, ty)) continue;
      out.push({ model: c === "o" ? art.boulder : art.trees[tileHash(tx, ty, 0) % art.trees.length]!, tx, ty });
    }
  }
  return out;
}

/** What a tile is when it is nothing but fill: bare grass (also under an edge tree) or deep forest. */
export function plainKind(map: Pick<LevelMap, "tile">, tx: number, ty: number): "grass" | "forest" | null {
  const c = map.tile(tx, ty);
  if (c === "." || c === "E") return "grass";
  if (c !== "#" && c !== "o") return null;
  return nextToOpen((x, y) => isWalkableChar(map.tile(x, y)), tx, ty) ? "grass" : "forest";
}

/** Horizontal runs of plain tiles, each drawn as one repeated fill instead of a stamp per tile. */
export function fillRuns(map: Tiles): { kind: "grass" | "forest"; tx: number; ty: number; w: number }[] {
  const runs: { kind: "grass" | "forest"; tx: number; ty: number; w: number }[] = [];
  for (let ty = 0; ty < map.height; ty++) {
    let open: (typeof runs)[number] | null = null;
    for (let tx = 0; tx < map.width; tx++) {
      const kind = plainKind(map, tx, ty);
      if (open && kind === open.kind) open.w++;
      else {
        open = kind ? { kind, tx, ty, w: 1 } : null;
        if (open) runs.push(open);
      }
    }
  }
  return runs;
}

/** The render-texture chunks of the baked ground. Throws when the map would need more texture memory than the budget. */
export function bakeChunks(widthPx: number, heightPx: number, chunkPx = 512): Rect[] {
  const bytes = widthPx * heightPx * 4;
  if (bytes > WORLD.maxBakeBytes) throw new Error(`Baked ground of ${widthPx}x${heightPx} needs ${bytes} bytes, over ${WORLD.maxBakeBytes}`);
  const chunks: Rect[] = [];
  for (let y = 0; y < heightPx; y += chunkPx) {
    for (let x = 0; x < widthPx; x += chunkPx) chunks.push({ x, y, w: Math.min(chunkPx, widthPx - x), h: Math.min(chunkPx, heightPx - y) });
  }
  return chunks;
}
