import { describe, expect, it } from "vitest";
import { BODY_SIZE } from "../src/config/feel";
import { level01 } from "../src/data/levels/level01";
import { parseLevel, TILE_SIZE } from "../src/game/level";
import { steer } from "../src/game/path";
import type { Vec } from "../src/types/shared";

const level = parseLevel(level01);
const HALF = BODY_SIZE / 2;

function blocked(x: number, y: number): boolean {
  return [-HALF, HALF - 0.01].some((dx) =>
    [-HALF, HALF - 0.01].some((dy) => level.solid(Math.floor((x + dx) / TILE_SIZE), Math.floor((y + dy) / TILE_SIZE))),
  );
}

/** Walks like an Arcade body against static walls: each axis moves only if it stays free. */
function chase(from: Vec, to: Vec): number {
  const p = { ...from };
  for (let i = 0; i < 2000; i++) {
    if (Math.hypot(to.x - p.x, to.y - p.y) <= 18) return i;
    const d = steer(level, p, to, HALF);
    if (!blocked(p.x + d.x, p.y)) p.x += d.x;
    if (!blocked(p.x, p.y + d.y)) p.y += d.y;
  }
  return Infinity;
}

const tile = (tx: number, ty: number): Vec => ({ x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE });

describe("steer", () => {
  it("heads straight for a visible target", () => {
    expect(steer(level, tile(2, 8), tile(6, 8), HALF)).toEqual({ x: 1, y: 0 });
  });

  it("goes round a pillar standing between", () => {
    const d = steer(level, tile(9, 3), tile(9, 8), HALF);
    expect(d.x).not.toBe(0);
  });

  it.each([
    ["above to below a pillar", tile(10, 2), tile(10, 7)],
    ["below to above a pillar", tile(20, 14), tile(20, 9)],
    ["side to side of a pillar", tile(6, 4), tile(13, 5)],
    ["corner to corner", tile(28, 1), tile(1, 15)],
  ])("reaches the target: %s", (_name, from, to) => {
    expect(chase(from, to)).toBeLessThan(2000);
  });

  it("reaches the hero from every spawn point behind every pillar", () => {
    const targets = [tile(9, 3), tile(10, 6), tile(19, 6), tile(20, 3), tile(9, 13), tile(20, 10)];
    for (const spawn of level.spawns) {
      for (const target of targets) expect(chase(spawn, target)).toBeLessThan(2000);
    }
  });
});
