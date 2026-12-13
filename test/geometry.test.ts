import { describe, expect, it } from "vitest";
import { BIOME_ART } from "../src/art/environment";
import { castle } from "../src/data/levels/castle";
import { cameraScroll } from "../src/render/camera";
import { edgeArrow, objectiveText, onScreen } from "../src/render/objective";
import { bakeChunks, edgeProps, fillRuns, plainKind, routeMask, scatterDecor, solidRects, tileHash, zoneTiles } from "../src/game/geometry";
import { gridOf } from "./helpers/grid";

const rows = (...r: string[]): { width: number; height: number; tile(tx: number, ty: number): string } => ({
  width: r[0]!.length,
  height: r.length,
  tile: (tx, ty) => r[ty]?.[tx] ?? "#",
});

describe("solidRects", () => {
  const area = (list: { w: number; h: number }[]): number => list.reduce((sum, r) => sum + r.w * r.h, 0);

  it("merges a 3x2 solid block into one rect", () => {
    const grid = gridOf(["..........", "..........", "..........", "...###....", "...###....", "..........", "..........", ".........."]);
    const inBlock = solidRects(grid).filter((r) => r.x >= 3 && r.x < 6 && r.y >= 3 && r.y < 5);
    expect(inBlock).toEqual([{ x: 3, y: 3, w: 3, h: 2 }]);
  });

  it("covers exactly the solid tiles that touch open ground, outer ring included", () => {
    const grid = gridOf(["#########", "#.......#", "#..#####.", "#..#####.", "#..#####.", "#..#####.", "#.......#", "#########"]);
    const rects = solidRects(grid);
    const covered = new Set<string>();
    for (const r of rects) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) covered.add(`${x},${y}`);
    expect(covered.size).toBe(area(rects)); // no overlap
    const touches = (tx: number, ty: number): boolean =>
      grid.solid(tx, ty) && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => !grid.solid(tx + dx, ty + dy)));
    for (let ty = -1; ty <= grid.height; ty++) {
      for (let tx = -1; tx <= grid.width; tx++) expect(covered.has(`${tx},${ty}`)).toBe(touches(tx, ty));
    }
    // The middle of the 5x4 block is never touched, so it is not in a rect.
    expect(covered.has("5,3")).toBe(false);
  });
});

describe("routeMask", () => {
  const m = rows("....", ".=-.", ".==.", "....");
  it("sets N=1 E=2 S=4 W=8 from the neighbours of the same route", () => {
    expect(routeMask(rows(".=.", ".==", "..."), 1, 1)).toBe(1 | 2);
    expect(routeMask(rows(".=.", "===", ".=."), 1, 1)).toBe(15);
    expect(routeMask(rows("...", ".=.", "..."), 1, 1)).toBe(0);
  });
  it("lets a trail join the route but not the other way round", () => {
    expect(routeMask(m, 2, 1)).toBe(8 | 4); // trail: main route to the west, main route to the south
    expect(routeMask(m, 1, 1)).toBe(4); // main route ignores the trail beside it
  });
  it("counts a gate, the start and the goal as route", () => {
    expect(routeMask(rows("=D=P=G"), 1, 0)).toBe(2 | 8);
    expect(routeMask(rows("=D=P=G"), 4, 0)).toBe(2 | 8);
  });
});

describe("scatterDecor", () => {
  const big = rows(
    ...Array.from({ length: 40 }, (_, y) =>
      Array.from({ length: 60 }, (_, x) => (y === 20 ? "=" : x === 30 ? "-" : x === 5 ? "#" : y === 3 ? "~" : x % 7 === 0 ? "," : ".")).join(""),
    ),
  );
  it("is repeatable and changes with the seed", () => {
    expect(scatterDecor(big, 9)).toEqual(scatterDecor(big, 9));
    expect(scatterDecor(big, 9)).not.toEqual(scatterDecor(big, 10));
    expect(scatterDecor(big, 9).length).toBeGreaterThan(20);
  });
  it("stays on grass: never on the route, a trail, a wall or a chasm, and the frame exists", () => {
    for (const { tx, ty, frame } of scatterDecor(big, 9)) {
      expect(".,").toContain(big.tile(tx, ty));
      expect(Number.isInteger(frame) && frame >= 0 && frame < 14).toBe(true);
    }
  });
  const framesIn = (biome: "cursedForest" | "frozenPeaks" | "castle"): number[] => {
    const decor = scatterDecor({ ...big, def: { ...castle, biome } }, 9);
    return [...new Set(decor.map((d) => d.frame))].sort((a, b) => a - b);
  };
  it("puts no grass tuft or root on castle stone", () => {
    expect(framesIn("castle")).toEqual([8, 9, 12, 13]);
  });
  it("puts no flower, grass or cursed orb on snow", () => {
    expect(framesIn("frozenPeaks")).toEqual([8, 9, 10, 11]);
  });
  it("uses the whole sheet in the forest", () => {
    expect(framesIn("cursedForest")).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
});

describe("edgeProps", () => {
  const m = rows("#####", "#o..#", "#...#", "#####");
  it("puts a tree on each wall tile beside open ground and a boulder on a rock, never deep inside", () => {
    const deep = rows("#######", "#######", "###.###", "#######", "#######");
    expect(edgeProps(deep).map((p) => `${p.tx},${p.ty}`).sort()).toEqual(["2,1", "3,1", "4,1", "2,2", "4,2", "2,3", "3,3", "4,3"].sort());
    const props = edgeProps(m);
    const rock = props.find((p) => p.tx === 1 && p.ty === 1);
    expect(rock?.model).toBe(BIOME_ART.cursedForest.boulder);
    for (const p of props.filter((q) => m.tile(q.tx, q.ty) === "#")) expect(BIOME_ART.cursedForest.trees).toContain(p.model);
    expect(edgeProps(m)).toEqual(props);
  });
});

describe("zoneTiles", () => {
  it("covers each zone tile by tile with the frame of its kind", () => {
    const tiles = zoneTiles([
      { kind: "icePatch", x: 2, y: 3, w: 2, h: 2 },
      { kind: "brazierFire", x: 9, y: 1, w: 1, h: 1 },
    ]);
    expect(tiles).toEqual([
      { kind: "icePatch", tx: 2, ty: 3 },
      { kind: "icePatch", tx: 3, ty: 3 },
      { kind: "icePatch", tx: 2, ty: 4 },
      { kind: "icePatch", tx: 3, ty: 4 },
      { kind: "brazierFire", tx: 9, ty: 1 },
    ]);
    expect(zoneTiles([])).toEqual([]);
  });
});

describe("tileHash", () => {
  it("is stable and spreads neighbours", () => {
    expect(tileHash(3, 4, 1)).toBe(tileHash(3, 4, 1));
    expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map((x) => tileHash(x, 0, 1) % 8)).size).toBeGreaterThan(3);
  });
});

describe("cameraScroll", () => {
  const view = { w: 480, h: 270 };
  it("centres on the target inside big bounds and stops at their edge", () => {
    const bounds = { x: 0, y: 0, w: 1000, h: 800 };
    expect(cameraScroll({ x: 500, y: 400 }, bounds, view)).toEqual({ x: 260, y: 265 });
    expect(cameraScroll({ x: 10, y: 10 }, bounds, view)).toEqual({ x: 0, y: 0 });
    expect(cameraScroll({ x: 990, y: 790 }, bounds, view)).toEqual({ x: 520, y: 530 });
  });
  it("centres the bounds when they are smaller than the view", () => {
    expect(cameraScroll({ x: 0, y: 0 }, { x: 100, y: 50, w: 256, h: 192 }, view)).toEqual({ x: 100 + 128 - 240, y: 50 + 96 - 135 });
  });
});

describe("objective arrow", () => {
  const view = { w: 480, h: 270 };
  it("sits on the inset border towards an off-screen target", () => {
    expect(edgeArrow({ x: 1000, y: 135 }, view, 14)).toEqual({ x: 466, y: 135, angle: 0 });
    const up = edgeArrow({ x: 240, y: -500 }, view, 14);
    expect(up.x).toBe(240);
    expect(up.y).toBeCloseTo(14);
    expect(up.angle).toBeCloseTo(-Math.PI / 2);
    const corner = edgeArrow({ x: 2000, y: 2000 }, view, 14);
    expect(onScreen(corner, view, 13.9)).toBe(true);
    expect(corner.x === 466 || corner.y === 256).toBe(true);
  });
  it("knows what is on screen", () => {
    expect(onScreen({ x: 100, y: 100 }, view, 14)).toBe(true);
    expect(onScreen({ x: 5, y: 100 }, view, 14)).toBe(false);
  });
  it("says what to do", () => {
    const f = { locked: false, cleared: false, goal: "Reach the shrine" } as const;
    expect(objectiveText(f)).toBe("Find the way");
    expect(objectiveText({ ...f, locked: true })).toBe("Defeat all enemies");
    expect(objectiveText({ ...f, cleared: true })).toBe("Reach the shrine");
  });
});

describe("fillRuns and bakeChunks", () => {
  const m = rows("#####..", "#..=.o~", "#.##E..");
  it("classifies plain tiles: grass beside open ground, deep forest, nothing for route or chasm", () => {
    expect([plainKind(m, 1, 1), plainKind(m, 3, 1), plainKind(m, 6, 1), plainKind(m, 4, 2), plainKind(m, 5, 1)]).toEqual(["grass", null, null, "grass", "grass"]);
    expect(plainKind(rows("#####", "#####", "##.##", "#####", "#####"), 0, 0)).toBe("forest");
  });
  it("covers each plain tile exactly once, in runs of one kind", () => {
    const runs = fillRuns(m);
    const covered: string[] = [];
    for (const r of runs) for (let i = 0; i < r.w; i++) covered.push(`${r.tx + i},${r.ty}`);
    const expected: string[] = [];
    for (let ty = 0; ty < m.height; ty++) for (let tx = 0; tx < m.width; tx++) if (plainKind(m, tx, ty)) expected.push(`${tx},${ty}`);
    expect(covered.sort()).toEqual(expected.sort());
    expect(runs.length).toBeLessThan(expected.length);
  });
  it("splits a 96x64 map into six chunks and refuses one over the texture budget", () => {
    const chunks = bakeChunks(96 * 16, 64 * 16);
    expect(chunks).toHaveLength(6);
    expect(chunks.reduce((sum, c) => sum + c.w * c.h, 0)).toBe(96 * 16 * 64 * 16);
    expect(bakeChunks(520, 16).map((c) => c.w)).toEqual([512, 8]);
    expect(() => bakeChunks(200 * 16, 100 * 16)).toThrow(/bytes/);
  });
});
