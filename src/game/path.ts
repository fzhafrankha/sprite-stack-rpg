import type { Vec } from "../types/shared";
import { TILE_SIZE, type Level } from "./level";

/** Distance between the points tested along a sight line. */
const SAMPLE_PX = 4;
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Unit direction for a body of half-width `half` walking from `from` to `to` around walls. */
export function steer(level: Level, from: Vec, to: Vec, half: number): Vec {
  const aim = clearLine(level, from, to, half) ? to : (nextTile(level, from, to) ?? to);
  const x = aim.x - from.x;
  const y = aim.y - from.y;
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

function clearLine(level: Level, from: Vec, to: Vec, half: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / SAMPLE_PX));
  for (let i = 0; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    if (blocked(level, x, y, half)) return false;
  }
  return true;
}

/** Whether a body of half-width `half` centred at (x, y) overlaps a wall. */
function blocked(level: Level, x: number, y: number, half: number): boolean {
  const edges = [-half, half - 0.01];
  return edges.some((dx) =>
    edges.some((dy) => level.solid(Math.floor((x + dx) / TILE_SIZE), Math.floor((y + dy) / TILE_SIZE))),
  );
}

/** How far, up to maxPx, that body can be pushed from `from` along the unit vector `dir`. */
export function clearDistance(level: Level, from: Vec, dir: Vec, maxPx: number, half: number): number {
  for (let d = 1; d <= maxPx; d++) {
    if (blocked(level, from.x + dir.x * d, from.y + dir.y * d, half)) return d - 1;
  }
  return maxPx;
}

/** Centre of the neighbouring tile that is one step closer to the target (breadth-first from the target). */
function nextTile(level: Level, from: Vec, to: Vec): Vec | null {
  const sx = Math.floor(from.x / TILE_SIZE);
  const sy = Math.floor(from.y / TILE_SIZE);
  const queue: [number, number][] = [[Math.floor(to.x / TILE_SIZE), Math.floor(to.y / TILE_SIZE)]];
  const seen = new Set([queue[0]![1] * level.width + queue[0]![0]]);
  for (const [x, y] of queue) {
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      const id = ny * level.width + nx;
      if (level.solid(nx, ny) || seen.has(id)) continue;
      if (nx === sx && ny === sy) return { x: (x + 0.5) * TILE_SIZE, y: (y + 0.5) * TILE_SIZE };
      seen.add(id);
      queue.push([nx, ny]);
    }
  }
  return null;
}
