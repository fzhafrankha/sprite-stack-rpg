import { describe, expect, it } from "vitest";
import { checkLevel } from "../src/game/levelCheck";
import type { ModelName } from "../src/stack/models";
import type { LevelDef } from "../src/types/level";

// 48x20 castle-style map: route P down-up, arena 0, a bend, arena 1, G. A side trail leads from the first
// leg through an optional arena (gate d) to a chest.
const BASE_TILES = [
  "################################################",
  "################################################",
  "################################################",
  "#############..E....E..#########################",
  "#...........#..........#....####################",
  "#.==========D==========D===.####################",
  "#.=.........#..........#..=.####################",
  "#.=.#########..........##.=.####################",
  "#.=.#########..E....E..##.=.####################",
  "#.=.#####################.=.###############...##",
  "#.=.#####################.=.###..E....E..##.G.##",
  "#.=.#####################.=...#..........#..=.##",
  "#.=.#######...E...E######.====D==========D===.##",
  "#.=.......#........######.....#..........#....##",
  "#.=-------d------C.############..........#######",
  "#.=.......#........############..E....E..#######",
  "#.=.#######........#############################",
  "#.=.#######...E...E#############################",
  "#.P.############################################",
  "#...############################################",
];
const wave = [[{ enemy: "grunt" as const, count: 2 }]];
const BASE: LevelDef = {
  id: "castle",
  name: "Test",
  biome: "castle",
  tiles: BASE_TILES,
  arenas: [
    { x: 12, y: 2, w: 12, h: 8, waves: wave },
    { x: 30, y: 9, w: 12, h: 8, waves: wave },
    { x: 10, y: 11, w: 10, h: 8, waves: wave, optional: true },
  ],
  props: [],
  canopy: [],
  decorSeed: 1,
};
const FOREST: LevelDef = { ...BASE, id: "forest-15", biome: "cursedForest", props: [{ model: "totem", tx: 6, ty: 3, landmark: true }] };

type Edit = readonly [tx: number, ty: number, c: string];
function edit(def: LevelDef, edits: readonly Edit[]): LevelDef {
  const tiles = def.tiles.map((row) => [...row]);
  for (const [tx, ty, c] of edits) tiles[ty]![tx] = c;
  return { ...def, tiles: tiles.map((row) => row.join("")) };
}
/** The same tile character along a row, x0..x1. */
const row = (y: number, x0: number, x1: number, c: string): Edit[] =>
  Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y, c] as const);
const has = (def: LevelDef, re: RegExp): boolean => checkLevel(def).some((m) => re.test(m));

describe("checkLevel passes a good map", () => {
  it("castle", () => expect(checkLevel(BASE)).toEqual([]));
  it("forest with a landmark", () => expect(checkLevel(FOREST)).toEqual([]));
});

describe("rule 1, format", () => {
  it("one G", () => expect(has(edit(BASE, [[44, 10, "."]]), /exactly one G/)).toBe(true));
  it("one P", () => expect(has(edit(BASE, [[2, 4, "P"]]), /exactly one P/)).toBe(true));
  it("known tiles", () => expect(has(edit(BASE, [[5, 5, "?"]]), /unknown tile/)).toBe(true));
  it("size", () => expect(has({ ...BASE, tiles: ["P.G"] }, /must be 16\.\.96/)).toBe(true));
});

describe("rule 2 and 3, the route", () => {
  it("forks", () => expect(has(edit(BASE, [[4, 6, "="]]), /route forks at \d+,\d+/)).toBe(true));
  it("is broken", () => expect(has(edit(BASE, [[6, 5, "."]]), /route broken/)).toBe(true));
  it("closed off", () => expect(has(edit(BASE, [[6, 4, "#"], [6, 5, "#"], [6, 6, "#"]]), /goal unreachable/)).toBe(true));
  it("a loop apart from the chain", () => {
    const loop = [[40, 3, "="], [41, 3, "="], [40, 4, "="], [41, 4, "="]] as const;
    expect(has(edit(BASE, loop), /route (forks|broken)/)).toBe(true);
  });
});

describe("rule 4, an arena cannot be bypassed", () => {
  // A strip along the south of arena 0 joins the meadow west of it to the one east of it.
  const strip = (c: string): LevelDef => edit(BASE, row(10, 4, 24, c));
  it("through plain grass", () => expect(has(strip("."), /arena 0 can be bypassed/)).toBe(true));
  it("along a side trail", () => expect(has(strip("-"), /arena 0 can be bypassed/)).toBe(true));
  it("over a bridge", () => expect(has(strip("h"), /arena 0 can be bypassed/)).toBe(true));
  it("through two gaps in the ring", () => {
    // Walks in through the west wall and out through the east one, never touching a gate.
    expect(has(edit(BASE, [[12, 4, "."], [23, 4, "."]]), /arena 0 can be bypassed/)).toBe(true);
  });
  it("the shut gates alone do not fail a sound map", () => expect(has(BASE, /bypassed/)).toBe(false));
  it("order", () => {
    const [a, b, c] = BASE.arenas;
    expect(has({ ...BASE, arenas: [b!, a!, c!] }, /arena order/)).toBe(true);
  });
});

describe("rule 5 and 6, length, turns, shape", () => {
  const straight = ["################", "#P====G.########", ...Array<string>(10).fill("#".repeat(16))];
  it("length", () => expect(has({ ...BASE, id: "forest-02", tiles: straight, arenas: [] }, /route length 6 < 45/)).toBe(true));
  it("turns", () => expect(has({ ...BASE, tiles: straight, arenas: [] }, /route has 0 turns/)).toBe(true));
  it("forest asks for more turns than the castle", () => {
    const castleOnly = edit(BASE, [[44, 11, "="], [44, 12, "."], [43, 12, "="]]);
    expect(has({ ...castleOnly, id: "forest-15" }, /turns/)).toBe(false);
  });
  it("not a box", () => {
    const wide = BASE.tiles.map((r, y) => [...r].map((c, x) => (c === "#" && (x + y) % 3 !== 0 ? "." : c)).join(""));
    expect(has({ ...BASE, tiles: wide }, /fills 0\.\d+ of its bounds/)).toBe(true);
  });
});

describe("rule 7, ground stays near a route", () => {
  it("a long meadow", () => expect(has(edit(BASE, row(18, 4, 9, ".")), /\d+,\d+ is \d+ steps from any route/)).toBe(true));
});

describe("rule 8, trails", () => {
  it("need a chest", () => expect(has(edit(BASE, [[17, 14, "-"]]), /trail at \d+,\d+ has no chest/)).toBe(true));
  it("join the route once", () => expect(has(edit(BASE, [[3, 13, "-"]]), /joins the route 2 times/)).toBe(true));
  it("do not hang loose", () => expect(has(edit(BASE, [[2, 13, "."], [3, 14, "."]]), /trail at \d+,\d+ joins the route 0 times/)).toBe(true));
});

describe("rule 9, arenas", () => {
  const arena0 = (patch: Partial<LevelDef["arenas"][number]>): LevelDef => ({ ...BASE, arenas: [{ ...BASE.arenas[0]!, ...patch }, ...BASE.arenas.slice(1)] });
  it("ring open", () => expect(has(edit(BASE, [[12, 3, "."]]), /arena 0: ring open at 12,3/)).toBe(true));
  it("two D gates", () => expect(has(edit(BASE, [[23, 5, "="]]), /arena 0: needs 2 D gates/)).toBe(true));
  it("one d gate when optional", () => expect(has(edit(BASE, [[10, 14, "-"]]), /arena 2: needs 1 d gate/)).toBe(true));
  it("gate outside a ring", () => expect(has(edit(BASE, [[6, 5, "D"]]), /gate at 6,5 is not on an arena ring/)).toBe(true));
  it("two spawns", () => expect(has(edit(BASE, [[15, 3, "."], [20, 3, "."], [15, 8, "."], [20, 8, "."]]), /arena 0: needs at least 2 E/)).toBe(true));
  it("spawn near a gate", () => expect(has(edit(BASE, [[13, 4, "E"]]), /arena 0: E at 13,4 is within 3 tiles of a gate/)).toBe(true));
  it("spawn outside", () => expect(has(edit(BASE, [[3, 8, "E"]]), /E at 3,8 is outside every arena/)).toBe(true));
  it("inner size", () => expect(has(arena0({ w: 9, h: 7 }), /arena 0: inner 7x5/)).toBe(true));
  it("waves", () => expect(has(arena0({ waves: [] }), /arena 0: waves are empty/)).toBe(true));
  it("overlap", () => expect(has({ ...BASE, arenas: [BASE.arenas[0]!, BASE.arenas[1]!, { ...BASE.arenas[2]!, y: 8 }] }, /arena 2 overlaps arena 0/)).toBe(true));
});

describe("rule 10, chests", () => {
  it("at most three", () => expect(has(edit(BASE, row(14, 12, 15, "C")), /chests: found 5/)).toBe(true));
  it("at least one", () => expect(has(edit(BASE, [[17, 14, "-"]]), /chests: found 0/)).toBe(true));
  it("reachable", () => expect(has(edit(BASE, [[45, 16, "C"]]), /chests: chest at 45,16 is unreachable/)).toBe(true));
});

describe("rule 11, props", () => {
  const withProps = (def: LevelDef, props: LevelDef["props"]): LevelDef => ({ ...def, props });
  it("known model", () => expect(has(withProps(BASE, [{ model: "nope" as unknown as ModelName, tx: 0, ty: 0 }]), /prop 0: unknown model/)).toBe(true));
  it("off the route", () => expect(has(withProps(BASE, [{ model: "stump", tx: 6, ty: 5 }]), /prop 0 sits on the route/)).toBe(true));
  it("a forest needs a landmark", () => expect(has({ ...FOREST, props: [] }, /no landmark near the route/)).toBe(true));
  it("a far landmark does not count", () => expect(has({ ...FOREST, props: [{ model: "totem", tx: 30, ty: 18, landmark: true }] }, /no landmark/)).toBe(true));
});

describe("rule 12, canopy", () => {
  it("not over an arena", () => expect(has({ ...BASE, canopy: [{ x: 14, y: 3, w: 3, h: 3 }] }, /canopy 0 covers arena 0/)).toBe(true));
  it("not near P", () => expect(has({ ...BASE, canopy: [{ x: 4, y: 16, w: 2, h: 2 }] }, /canopy 0 is within 3 tiles of P/)).toBe(true));
  it("not near G", () => expect(has({ ...BASE, canopy: [{ x: 46, y: 8, w: 1, h: 1 }] }, /canopy 0 is within 3 tiles of G/)).toBe(true));
  it("a far canopy is fine", () => expect(has({ ...BASE, canopy: [{ x: 28, y: 0, w: 4, h: 3 }] }, /canopy/)).toBe(false));
});

describe("rule 13, budget", () => {
  it("counts stacked sprites", () => {
    const props = Array.from({ length: 300 }, () => ({ model: "stump" as const, tx: 0, ty: 0 }));
    expect(has({ ...BASE, props }, /\d+ stacked sprites > 260/)).toBe(true);
  });
});
