import { LEVELS } from "../data/levels";
import type { ArenaInfo, LevelDef, LevelMap, TilePos } from "../types/level";
import type { Vec } from "../types/shared";

export const TILE_SIZE = 16;

/** Tiles of the one route from P to G. */
export const MAIN_ROUTE = "=HSDPG";
/** Tiles of the side trails, which always lead to a chest. */
export const SIDE_ROUTE = "-hsdC";
const GROUND = ".,E";
const SOLID = "#o~%";
const KNOWN = MAIN_ROUTE + SIDE_ROUTE + GROUND + SOLID;
const SIZE = { minW: 16, maxW: 96, minH: 12, maxH: 64 };
/** Only the ids of real levels: a stray id would get the wrong demands and the wrong save slot. */
const LEVEL_IDS: ReadonlySet<string> = new Set(LEVELS.map((l) => l.id));

/** Whether the tile can be walked on when every gate is open. */
export function isWalkableChar(c: string): boolean {
  return KNOWN.includes(c) && !SOLID.includes(c);
}

const centre = (tx: number, ty: number): Vec => ({ x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE });

/** Throws only for a malformed map (rule 1 of the level check); every other rule is checkLevel's. */
export function parseLevel(def: LevelDef): LevelMap {
  const { id, tiles } = def;
  const fail = (reason: string): never => {
    throw new Error(`Level "${id}": ${reason}`);
  };
  if (!LEVEL_IDS.has(id)) fail("unknown level id");
  const width = tiles[0]?.length ?? 0;
  const height = tiles.length;
  if (width < SIZE.minW || width > SIZE.maxW || height < SIZE.minH || height > SIZE.maxH) {
    fail(`is ${width}x${height}, must be ${SIZE.minW}..${SIZE.maxW} x ${SIZE.minH}..${SIZE.maxH}`);
  }
  const found = new Map<string, Vec[]>();
  tiles.forEach((row, ty) => {
    if (row.length !== width) fail(`row ${ty} has length ${row.length}, expected ${width}`);
    [...row].forEach((c, tx) => {
      if (!KNOWN.includes(c)) fail(`unknown tile "${c}" at ${tx},${ty}`);
      const list = found.get(c) ?? [];
      if (!found.has(c)) found.set(c, list);
      list.push(centre(tx, ty));
    });
  });
  const one = (c: string): Vec => {
    const all = found.get(c) ?? [];
    return all.length === 1 ? all[0]! : fail(`needs exactly one ${c}, found ${all.length}`);
  };
  const start = one("P");
  const goal = one("G");

  const tile = (tx: number, ty: number): string => tiles[ty]?.[tx] ?? "#";
  const inside = (r: { x: number; y: number; w: number; h: number }, tx: number, ty: number): boolean =>
    tx >= r.x && ty >= r.y && tx < r.x + r.w && ty < r.y + r.h;

  const arenas: ArenaInfo[] = def.arenas.map((a, index) => {
    const rect = { x: a.x, y: a.y, w: a.w, h: a.h };
    const inner = { x: a.x + 1, y: a.y + 1, w: a.w - 2, h: a.h - 2 };
    const gates: TilePos[] = [];
    const spawns: Vec[] = [];
    for (let ty = rect.y; ty < rect.y + rect.h; ty++) {
      for (let tx = rect.x; tx < rect.x + rect.w; tx++) {
        const c = tile(tx, ty);
        if (inside(inner, tx, ty)) {
          if (c === "E") spawns.push(centre(tx, ty));
        } else if (c === "D" || c === "d") gates.push({ tx, ty });
      }
    }
    return { index, rect, inner, gates, spawns, waves: a.waves, optional: a.optional ?? false };
  });

  const closed = new Set<number>();
  return {
    def,
    width,
    height,
    tile,
    solid: (tx, ty) => !isWalkableChar(tile(tx, ty)) || closed.has(ty * width + tx),
    start,
    goal,
    chests: found.get("C") ?? [],
    arenas,
    setGates(arena, shut) {
      for (const { tx, ty } of arenas[arena]?.gates ?? []) {
        if (shut) closed.add(ty * width + tx);
        else closed.delete(ty * width + tx);
      }
    },
  };
}
