import type { EnemyId, Vec } from "../types/shared";

export const TILE_SIZE = 16;

export interface LevelDef {
  id: string;
  /** One string per row: `#` wall, `.` floor, `P` start, `E` spawn point. */
  tiles: string[];
  waves: { enemy: EnemyId; count: number }[][];
}

export interface Level {
  /** Size in tiles. */
  width: number;
  height: number;
  /** Takes tile coordinates; anything outside the map is solid. */
  solid(tx: number, ty: number): boolean;
  /** Pixel position at the center of the tile. */
  start: Vec;
  spawns: Vec[];
}

export function parseLevel(def: LevelDef): Level {
  const { id, tiles, waves } = def;
  const fail = (reason: string): never => {
    throw new Error(`Level "${id}": ${reason}`);
  };

  const width = tiles[0]?.length ?? 0;
  const starts: Vec[] = [];
  const spawns: Vec[] = [];
  tiles.forEach((row, ty) => {
    if (row.length !== width) fail(`row ${ty} has length ${row.length}, expected ${width}`);
    [...row].forEach((tile, tx) => {
      const center = { x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE };
      if (tile === "P") starts.push(center);
      else if (tile === "E") spawns.push(center);
      else if (tile !== "#" && tile !== ".") fail(`unknown tile "${tile}" at ${tx},${ty}`);
    });
  });

  const [start] = starts;
  if (!start || starts.length !== 1) return fail(`needs exactly one P, found ${starts.length}`);
  if (spawns.length === 0) fail("needs at least one E");
  if (waves.length === 0) fail("needs at least one wave");
  const badWave = waves.some(
    (wave) => wave.length === 0 || wave.some((g) => !Number.isInteger(g.count) || g.count < 1),
  );
  if (badWave) fail("every wave needs enemies with a positive whole count");

  return {
    width,
    height: tiles.length,
    solid: (tx, ty) => (tiles[ty]?.[tx] ?? "#") === "#",
    start,
    spawns,
  };
}

export class WaveRunner {
  private index = 0;
  private done = false;

  constructor(private readonly waves: LevelDef["waves"]) {}

  get cleared(): boolean {
    return this.done;
  }

  /** Returns the next wave once no enemy is alive, otherwise null. */
  next(alive: number): EnemyId[] | null {
    if (alive > 0) return null;
    const wave = this.waves[this.index];
    if (!wave) {
      this.done = true;
      return null;
    }
    this.index++;
    return wave.flatMap(({ enemy, count }) => Array<EnemyId>(count).fill(enemy));
  }
}
