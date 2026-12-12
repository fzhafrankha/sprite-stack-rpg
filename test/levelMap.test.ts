import { describe, expect, it } from "vitest";
import { isWalkableChar, MAIN_ROUTE, parseLevel, SIDE_ROUTE, TILE_SIZE } from "../src/game/levelMap";
import type { LevelDef } from "../src/types/level";

// 16x12: route P -> gate -> arena -> gate -> G along row 5, a trail to a chest below the start.
const TILES = [
  "################",
  "#o..............",
  "#....##########.",
  "#....#..E.....#.",
  "#....#........#.",
  "#P===D========DG",
  "#.-..#........#.",
  "#.C..#.....E..#.",
  "#....#........#.",
  "#....##########.",
  "#%..............",
  "~~~~~~~~~~~~~~~~",
];
const def: LevelDef = {
  id: "forest-01",
  name: "Test",
  biome: "cursedForest",
  tiles: TILES,
  arenas: [{ x: 5, y: 2, w: 10, h: 8, waves: [[{ enemy: "grunt", count: 2 }]] }],
  props: [],
  canopy: [],
  decorSeed: 1,
};
const centre = (tx: number, ty: number): { x: number; y: number } => ({
  x: (tx + 0.5) * TILE_SIZE,
  y: (ty + 0.5) * TILE_SIZE,
});

describe("parseLevel", () => {
  it.each(["forest-01", "forest-15", "castle"] as const)("accepts the level id %s", (id) => {
    expect(() => parseLevel({ ...def, id })).not.toThrow();
  });

  it.each(["forest-00", "forest-16", "forest-19"] as const)("rejects the level id %s", (id) => {
    expect(() => parseLevel({ ...def, id })).toThrow("unknown level id");
  });

  it("reads size, start, goal, chests and solid tiles", () => {
    const m = parseLevel(def);
    expect([m.width, m.height, m.start, m.goal, m.chests]).toEqual([16, 12, centre(1, 5), centre(15, 5), [centre(2, 7)]]);
    expect([m.solid(0, 0), m.solid(1, 1), m.solid(0, 11), m.solid(1, 10), m.solid(2, 5), m.solid(-1, 3)]).toEqual([
      true,
      true,
      true,
      true,
      false,
      true,
    ]);
    expect([m.tile(2, 6), m.tile(16, 0)]).toEqual(["-", "#"]);
  });

  it("finds each arena's inside, gates and spawn points", () => {
    const [arena] = parseLevel(def).arenas;
    expect(arena).toEqual({
      index: 0,
      rect: { x: 5, y: 2, w: 10, h: 8 },
      inner: { x: 6, y: 3, w: 8, h: 6 },
      gates: [
        { tx: 5, ty: 5 },
        { tx: 14, ty: 5 },
      ],
      spawns: [centre(8, 3), centre(11, 7)],
      waves: [[{ enemy: "grunt", count: 2 }]],
      optional: false,
    });
  });

  it("makes an arena's gates solid only while closed", () => {
    const m = parseLevel(def);
    expect(m.solid(5, 5)).toBe(false);
    m.setGates(0, true);
    expect([m.solid(5, 5), m.solid(14, 5), m.solid(7, 5)]).toEqual([true, true, false]);
    m.setGates(0, false);
    expect(m.solid(14, 5)).toBe(false);
  });

  it.each<[string, string[], RegExp]>([
    ["no goal", TILES.map((r) => r.replace("G", ".")), /exactly one G/],
    ["two starts", TILES.map((r, y) => (y === 1 ? r.replace("o", "P") : r)), /exactly one P/],
    ["uneven rows", [...TILES.slice(0, 11), "~~~"], /length/],
    ["an unknown character", TILES.map((r, y) => (y === 1 ? r.replace("o", "?") : r)), /unknown/],
    ["a map below 16x12", TILES.slice(1), /16\.\.96/],
  ])("rejects %s", (_name, tiles, message) => {
    expect(() => parseLevel({ ...def, tiles })).toThrow(message);
  });
});

describe("tile classes", () => {
  it("keeps the main route and the side trails apart, and walkable", () => {
    expect([...MAIN_ROUTE].some((c) => SIDE_ROUTE.includes(c))).toBe(false);
    expect([...MAIN_ROUTE, ...SIDE_ROUTE, ".", ",", "E"].every(isWalkableChar)).toBe(true);
    expect([..."#o~%?"].some(isWalkableChar)).toBe(false);
  });
});
