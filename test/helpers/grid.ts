import type { Grid } from "../../src/game/path";
import type { Vec } from "../../src/types/shared";

const TILE = 16;

/** A map for rule tests: `#` is solid, `P` the start, `E` spawn points, anything else open floor. Not a level. */
export function gridOf(rows: readonly string[]): Grid & { start: Vec; spawns: Vec[] } {
  const centre = (tx: number, ty: number): Vec => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });
  const find = (c: string): Vec[] =>
    rows.flatMap((row, ty) => [...row].flatMap((tile, tx) => (tile === c ? [centre(tx, ty)] : [])));
  return {
    width: rows[0]?.length ?? 0,
    height: rows.length,
    solid: (tx, ty) => (rows[ty]?.[tx] ?? "#") === "#",
    start: find("P")[0] ?? centre(0, 0),
    spawns: find("E"),
  };
}

/** The first prototype arena: 30x17, walled, with four 2x2 pillars. */
export const PILLARS: readonly string[] = [
  "##############################",
  "#............................#",
  "#..............E.........E...#",
  "#............................#",
  "#........##........##........#",
  "#........##........##........#",
  "#............................#",
  "#............................#",
  "#...P.....................E..#",
  "#............................#",
  "#............................#",
  "#........##........##........#",
  "#........##........##........#",
  "#............................#",
  "#..............E.........E...#",
  "#............................#",
  "##############################",
];
