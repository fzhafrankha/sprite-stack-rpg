import { describe, expect, it } from "vitest";
import { checkLevel } from "../src/game/levelCheck";
import type { ModelName } from "../src/stack/models";
import type { LevelDef } from "../src/types/level";

// 64x30 castle-style map: route P north, east through arena 0, down and east through the large arena 1, up to G.
// A short chest trail and a trail through an optional arena (gate d) leave the first leg.
const BASE_TILES = [
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~############~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~o..E....E..o~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~...........o...oo.....o......~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.==========D==========D=====.~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.=.........o..........o....=.~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.=.~~~~~~~~o...oo.....o~~~.=.~~######################~~~~~...~~",
  "~.=.~~~~~~~~#..E....E..#~~~.=.~~#....................#~~~~~.G.~~",
  "~.=.~~~~~~~~############~~~.=.~~#...E.....E.....E....#~~~~~.=.~~",
  "~.=.~~~~~~~~~~~~~~~~~~~~~~~.=.~~o....................o~~~~~.=.~~",
  "~.=.~~~~~~~~~~~~~~~~~~~~~~~.=...o...........o........o......=.~~",
  "~.=.~~~~~~~~~~~~~~~~~~~~~~~.====D====================D=======.~~",
  "~.=.~~~~~~~~~~~~~~~~~~~~~~~.....o.....oo..........o..o........~~",
  "~.=.......~~~~~~~~~~~~~~~~~~~~~~o....................o~~~~~~~~~~",
  "~.=-----C.~~~~~~~~~~~~~~~~~~~~~~#...........oo.......#~~~~~~~~~~",
  "~.=.......~~~~~~~~~~~~~~~~~~~~~~#...E.....E.....E....#~~~~~~~~~~",
  "~.=.~~~~~~~~~~~~~~~~~~~~~~~~~~~~#....................#~~~~~~~~~~",
  "~.=.~~~~~~~~~~~~~~~~~~~~~~~~~~~~######################~~~~~~~~~~",
  "~.=.~~~~~~##########~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.=.~~~~~~o........#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.=.......o...o.o..#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.=-------d------C.#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.=.......o........#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.=.~~~~~~o..oE..oE#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.=.~~~~~~#........#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~.P.~~~~~~##########~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~...~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
];
const wave = [[{ enemy: "grunt" as const, count: 2 }]];
const BASE: LevelDef = {
  id: "castle",
  name: "Test",
  biome: "castle",
  tiles: BASE_TILES,
  arenas: [
    { x: 12, y: 2, w: 12, h: 8, waves: wave },
    { x: 32, y: 7, w: 22, h: 12, waves: wave },
    { x: 10, y: 19, w: 10, h: 8, waves: wave, optional: true },
  ],
  props: [],
  canopy: [],
  decorSeed: 1,
};
const FOREST: LevelDef = {
  ...BASE,
  id: "forest-15",
  biome: "cursedForest",
  props: [
    { model: "totem", tx: 6, ty: 3, landmark: true },
    { model: "ruin", tx: 25, ty: 8, landmark: true },
    { model: "totem", tx: 58, ty: 14, landmark: true },
  ],
};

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
  it("forest with landmarks", () => expect(checkLevel(FOREST)).toEqual([]));
});

const column = (x: number, y0: number, y1: number, c: string): Edit[] =>
  Array.from({ length: y1 - y0 + 1 }, (_, i) => [x, y0 + i, c] as const);
const block = (x0: number, y0: number, w: number, h: number, c: string): Edit[] =>
  Array.from({ length: w * h }, (_, i) => [x0 + (i % w), y0 + Math.floor(i / w), c] as const);

describe("rule 1, format", () => {
  it("one G", () => expect(has(edit(BASE, [[60, 8, "."]]), /exactly one G/)).toBe(true));
  it("one P", () => expect(has(edit(BASE, [[2, 4, "P"]]), /exactly one P/)).toBe(true));
  it("known tiles", () => expect(has(edit(BASE, [[5, 5, "?"]]), /unknown tile/)).toBe(true));
  it("size", () => expect(has({ ...BASE, tiles: ["P.G"] }, /must be 16\.\.96/)).toBe(true));
});

describe("rule 2 and 3, the route", () => {
  it("forks", () => expect(has(edit(BASE, [[4, 6, "="]]), /route forks at \d+,\d+/)).toBe(true));
  it("is broken", () => expect(has(edit(BASE, [[6, 5, "."]]), /route broken/)).toBe(true));
  it("closed off", () => expect(has(edit(BASE, [[6, 4, "#"], [6, 5, "#"], [6, 6, "#"]]), /goal unreachable/)).toBe(true));
  it("a loop apart from the chain", () => {
    expect(has(edit(BASE, block(55, 10, 2, 2, "=")), /route (forks|broken)/)).toBe(true);
  });
});

describe("rule 4, an arena cannot be bypassed", () => {
  // A strip along the south of arena 0 joins the meadow west of it to the one east of it.
  const strip = (c: string): LevelDef => edit(BASE, row(10, 4, 26, c));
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
  it("order counts every gate, not only the first", () => {
    // Arena 1 shares its west ring column with arena 0's east gate: its gate is not after all of arena 0's.
    const [a, , c] = BASE.arenas;
    expect(has({ ...BASE, arenas: [a!, { ...BASE.arenas[1]!, x: 23, y: 2, w: 12, h: 8 }, c!] }, /arena order/)).toBe(true);
  });
});

describe("a shortcut over grass", () => {
  it("fails when the way to G is shorter than the road", () => expect(has(edit(BASE, row(10, 4, 26, ".")), /shortcut: G is \d+ steps/)).toBe(true));
  it("a sound map keeps to the road", () => expect(has(BASE, /shortcut/)).toBe(false));
});

describe("rule 5 and 6, length, turns, shape", () => {
  const straight = ["################", "#P====G.########", ...Array<string>(10).fill("#".repeat(16))];
  it("length", () => expect(has({ ...BASE, id: "forest-02", tiles: straight, arenas: [] }, /route length 6 < 45/)).toBe(true));
  it("turns", () => expect(has({ ...BASE, tiles: straight, arenas: [] }, /route has 0 turns/)).toBe(true));
  it("forest asks for more turns than the castle", () => {
    const threeTurns = edit(BASE, [...column(60, 8, 11, "."), [60, 12, "G"]]);
    expect(has(threeTurns, /turns/)).toBe(false);
    expect(has({ ...threeTurns, id: "forest-15" }, /route has 3 turns, needs 4/)).toBe(true);
  });
  it("not a box", () => {
    const wide = BASE.tiles.map((r, y) => [...r].map((c, x) => ("#~".includes(c) && (x + y) % 3 !== 0 ? "." : c)).join(""));
    expect(has({ ...BASE, tiles: wide }, /fills 0\.\d+ of its bounds/)).toBe(true);
  });
});

describe("rule 7, ground stays near a route", () => {
  it("a long verge", () => expect(has(edit(BASE, row(27, 4, 9, ".")), /\d+,\d+ is \d+ steps from any route/)).toBe(true));
  it("a 7x6 meadow glued to the road leads nowhere", () => expect(has(edit(BASE, block(4, 7, 7, 6, ".")), /meadow of \d+ tiles/)).toBe(true));
  it("a small clearing is fine", () => expect(has(edit(BASE, block(4, 7, 3, 3, ".")), /meadow/)).toBe(false));
});

describe("rule 8, trails", () => {
  it("need a chest", () => expect(has(edit(BASE, [[8, 15, "-"]]), /trail at \d+,\d+ has no chest/)).toBe(true));
  it("join the route once", () => expect(has(edit(BASE, [[3, 14, "-"]]), /joins the route 2 times/)).toBe(true));
  it("do not hang loose", () => expect(has(edit(BASE, [[3, 15, "."]]), /trail at \d+,\d+ joins the route 0 times/)).toBe(true));
  it("do not leave at a bend", () => {
    expect(has(edit(BASE, [[2, 4, "-"], [2, 3, "-"], [2, 2, "C"]]), /leaves the route at a bend/)).toBe(true);
  });
});

describe("rule 9, arenas", () => {
  const arena0 = (patch: Partial<LevelDef["arenas"][number]>): LevelDef => ({ ...BASE, arenas: [{ ...BASE.arenas[0]!, ...patch }, ...BASE.arenas.slice(1)] });
  const noCover = block(16, 4, 2, 1, ".").concat(block(16, 7, 2, 1, "."));
  it("ring open", () => expect(has(edit(BASE, [[12, 3, "."]]), /arena 0: ring open at 12,3/)).toBe(true));
  it("two D gates", () => expect(has(edit(BASE, [[23, 5, "="]]), /arena 0: needs 2 D gates/)).toBe(true));
  it("one d gate when optional", () => expect(has(edit(BASE, [[10, 22, "-"]]), /arena 2: needs 1 d gate/)).toBe(true));
  it("gate outside a ring", () => expect(has(edit(BASE, [[6, 5, "D"]]), /gate at 6,5 is not on an arena ring/)).toBe(true));
  it("a gate in a ring corner opens onto nothing", () => expect(has(edit(BASE, [[12, 2, "D"]]), /arena 0: gate at 12,2 does not open onto the floor/)).toBe(true));
  it("spawns", () => expect(has(edit(BASE, [[15, 3, "."], [20, 3, "."], [15, 8, "."], [20, 8, "."]]), /arena 0: needs at least 2 E/)).toBe(true));
  it("spawns scale with the biggest wave", () => {
    const crowd = [[{ enemy: "grunt" as const, count: 9 }]];
    expect(has(arena0({ waves: crowd }), /arena 0: needs at least 5 E, has 4/)).toBe(true);
  });
  it("spawn near a gate", () => expect(has(edit(BASE, [[13, 4, "E"]]), /arena 0: E at 13,4 is within 3 tiles of a gate/)).toBe(true));
  it("spawn outside", () => expect(has(edit(BASE, [[3, 8, "E"]]), /E at 3,8 is outside every arena/)).toBe(true));
  it("spawn walled in", () => expect(has(edit(BASE, [[22, 3, "E"], [21, 3, "o"], [22, 4, "o"]]), /arena 0: E at 22,3 is walled in/)).toBe(true));
  it("inner size", () => expect(has(arena0({ w: 9, h: 7 }), /arena 0: inner 7x5/)).toBe(true));
  it("waves", () => expect(has(arena0({ waves: [] }), /arena 0: waves are empty/)).toBe(true));
  it("overlap", () => expect(has({ ...BASE, arenas: [BASE.arenas[0]!, BASE.arenas[1]!, { ...BASE.arenas[2]!, y: 8 }] }, /arena 2 overlaps arena 0/)).toBe(true));
  it("cover", () => expect(has(edit(BASE, noCover), /arena 0: only 0 cover tiles inside/)).toBe(true));
  it("no chasm beside a gate", () => expect(has(edit(BASE, [[12, 6, "~"]]), /arena 0: chasm beside the gate at 12,5/)).toBe(true));
  it("a chasm in the floor beside a gate", () => expect(has(edit(BASE, [[13, 6, "~"]]), /arena 0: chasm beside the gate at 12,5/)).toBe(true));
  it("rocks, not pines, beside a gate", () => expect(has(edit(BASE, [[12, 4, "#"]]), /arena 0: tree wall beside the gate at 12,5/)).toBe(true));
  it("a large arena", () => expect(has({ ...BASE, arenas: [BASE.arenas[0]!, { ...BASE.arenas[1]!, w: 12, h: 8 }, BASE.arenas[2]!] }, /no arena is 18x10 or larger/)).toBe(true));
});

describe("rhythm", () => {
  const dropArena = (i: number, gates: readonly Edit[]): LevelDef => ({ ...edit(BASE, gates), arenas: BASE.arenas.filter((_, k) => k !== i) });
  const bothMain = (gates: readonly Edit[]): LevelDef => ({ ...edit(BASE, gates), arenas: [BASE.arenas[2]!] });
  it("no long stretch without a fight", () => {
    const gates: Edit[] = [[12, 5, "="], [23, 5, "="], [32, 12, "="], [53, 12, "="]];
    expect(has(bothMain(gates), /no fight for \d+ route tiles/)).toBe(true);
  });
  it("no long stretch without a fight or a chest", () => {
    const loneArena = dropArena(1, [[32, 12, "="], [53, 12, "="]]);
    expect(has(loneArena, /no fight or chest for \d+ route tiles/)).toBe(true);
  });
  it("starts with a walk", () => {
    const shortLead = edit(BASE, [...column(2, 6, 26, "."), [2, 5, "P"]]);
    expect(has(shortLead, /first gate is \d+ tiles from P/)).toBe(true);
  });
});

describe("rule 10, chests", () => {
  it("at most three", () => expect(has(edit(BASE, [[5, 15, "C"], [6, 15, "C"]]), /chests: found 4/)).toBe(true));
  it("at least one", () => expect(has(edit(BASE, [[8, 15, "-"], [17, 22, "-"]]), /chests: found 0/)).toBe(true));
  it("reachable", () => expect(has(edit(BASE, [[50, 24, "C"]]), /chests: chest at 50,24 is unreachable/)).toBe(true));
});

describe("rule 11, props", () => {
  const withProps = (def: LevelDef, props: LevelDef["props"]): LevelDef => ({ ...def, props });
  it("known model", () => expect(has(withProps(BASE, [{ model: "nope" as unknown as ModelName, tx: 0, ty: 0 }]), /prop 0: unknown model/)).toBe(true));
  it("off the route", () => expect(has(withProps(BASE, [{ model: "stump", tx: 6, ty: 5 }]), /prop 0 sits on the route/)).toBe(true));
  it("a forest needs a landmark", () => expect(has({ ...FOREST, props: [] }, /no landmark near the route/)).toBe(true));
  it("a far landmark does not count", () => expect(has({ ...FOREST, props: [{ model: "totem", tx: 50, ty: 25, landmark: true }] }, /no landmark/)).toBe(true));
  it("one landmark per stretch", () => expect(has({ ...FOREST, props: FOREST.props.slice(2) }, /no landmark near the route for \d+ tiles/)).toBe(true));
});

describe("the look of the road", () => {
  it("no pine touches the road", () => expect(has(edit(BASE, [[3, 10, "#"]]), /pine at 3,10 touches the road/)).toBe(true));
  it("no prop beside a gate", () => expect(has({ ...BASE, props: [{ model: "stump", tx: 13, ty: 6 }] }, /prop 0 is next to the gate at 12,5/)).toBe(true));
  it("an elder tree stays three tiles off the road", () => {
    expect(has({ ...FOREST, props: [...FOREST.props, { model: "elderTree", tx: 5, ty: 7 }] }, /elderTree at 5,7 is 2 tiles from the road/)).toBe(true);
    expect(has({ ...FOREST, props: [...FOREST.props, { model: "elderTree", tx: 5, ty: 8 }] }, /elderTree/)).toBe(false);
  });
  it("canopy stays a tile clear of the road", () => {
    expect(has({ ...BASE, canopy: [{ x: 5, y: 4, w: 3, h: 3 }] }, /canopy 0 covers the road/)).toBe(true);
    expect(has({ ...BASE, canopy: [{ x: 5, y: 6, w: 3, h: 2 }] }, /canopy 0 covers the road/)).toBe(true);
    expect(has({ ...BASE, canopy: [{ x: 5, y: 7, w: 3, h: 2 }] }, /canopy 0 covers the road/)).toBe(false);
  });
  it("no flowers in the castle", () => expect(has(edit(BASE, [[3, 8, ","]]), /flower at 3,8 in the castle/i)).toBe(true));
});

describe("rule 12, canopy", () => {
  it("not over an arena", () => expect(has({ ...BASE, canopy: [{ x: 14, y: 3, w: 3, h: 3 }] }, /canopy 0 covers arena 0/)).toBe(true));
  it("not near P", () => expect(has({ ...BASE, canopy: [{ x: 4, y: 24, w: 2, h: 2 }] }, /canopy 0 is within 3 tiles of P/)).toBe(true));
  it("not near G", () => expect(has({ ...BASE, canopy: [{ x: 62, y: 8, w: 1, h: 1 }] }, /canopy 0 is within 3 tiles of G/)).toBe(true));
  it("a far canopy is fine", () => expect(has({ ...BASE, canopy: [{ x: 28, y: 22, w: 4, h: 3 }] }, /canopy/)).toBe(false));
});

describe("rule 13, budget", () => {
  it("counts stacked sprites", () => {
    const props = Array.from({ length: 300 }, () => ({ model: "stump" as const, tx: 0, ty: 0 }));
    expect(has({ ...BASE, props }, /\d+ stacked sprites > 260/)).toBe(true);
  });
});

describe("zones", () => {
  type Zone = NonNullable<LevelDef["zones"]>[number];
  const zone = (kind: Zone["kind"], x: number, y: number, w = 1, h = 1): Zone => ({ kind, x, y, w, h });
  const zoned = (zones: Zone[], props: LevelDef["props"] = []): LevelDef => ({ ...BASE, zones, props });
  const brazier = { model: "brazier" as const, tx: 4, ty: 7 };
  it("a sheltered hazard off the road passes", () => expect(checkLevel(zoned([zone("brazierFire", 3, 7, 2, 2)], [brazier]))).toEqual([]));
  it("only the biome's kinds", () => expect(has(zoned([zone("cursedPool", 4, 7)]), /zone 0: cursedPool is not allowed/)).toBe(true));
  it("not on P", () => expect(has(zoned([zone("brazierFire", 2, 26)], [brazier]), /zone 0: covers P at 2,26/)).toBe(true));
  it("not on a gate", () => expect(has(zoned([zone("brazierFire", 12, 5)], [brazier]), /zone 0: covers D at 12,5/)).toBe(true));
  it("not on a spawn", () => expect(has(zoned([zone("brazierFire", 15, 3)], [brazier]), /zone 0: covers E at 15,3/)).toBe(true));
  it("no hazard across the only way", () => {
    expect(has(zoned([zone("brazierFire", 1, 10, 3, 1)], [brazier]), /hazard zones cut the way from P to G/)).toBe(true);
  });
  it("a hazard with a way round is fine", () => expect(has(zoned([zone("brazierFire", 2, 10, 1, 1)], [brazier]), /hazard zones/)).toBe(false));
  it("a brazier zone holds its brazier", () => expect(has(zoned([zone("brazierFire", 3, 7)]), /zone 0: brazierFire has no brazier/)).toBe(true));

  // The same map as a peaks level, so ice and campfires are allowed and the cold applies.
  const cold = (zones: Zone[], props: LevelDef["props"] = []): LevelDef => ({ ...FOREST, biome: "frozenPeaks", zones, props: [...FOREST.props, ...props] });
  const fire = { model: "campfire" as const, tx: 4, ty: 7 };
  it("ice may cover the road", () => expect(has(cold([zone("icePatch", 1, 10, 3, 1)]), /hazard zones/)).toBe(false));
  it("but not the whole way through a boss fight", () => {
    const boss = { ...BASE.arenas[0]!, waves: [[{ enemy: "frostGiant" as const, count: 1 }]] };
    const def = { ...cold([zone("icePatch", 17, 3, 1, 6)]), arenas: [boss, BASE.arenas[1]!, BASE.arenas[2]!] };
    expect(has(def, /hazard zones cut the way/)).toBe(true);
  });
  it("a campfire zone holds its campfire", () => expect(has(cold([zone("campfire", 3, 7)]), /zone 0: campfire has no campfire/)).toBe(true));
  it("the cold asks for a fire on the road before every required arena", () => {
    expect(has(cold([]), /arena 0: no campfire in the 24 route tiles before its gate/)).toBe(true);
    // Arena 0's first gate is at 12,5; the road passes 2..11,5 just before it.
    const before = cold([zone("campfire", 4, 5, 1, 3)], [fire]);
    expect(has(before, /arena 0: no campfire/)).toBe(false);
    expect(has(before, /arena 1: no campfire/)).toBe(true);
    expect(has(before, /arena 2: no campfire/)).toBe(false);
  });

  const desert = (zones: Zone[]): LevelDef => ({ ...FOREST, biome: "scorchedDesert", zones });
  it("quicksand beside the road is fine", () => expect(has(desert([zone("quicksand", 3, 7, 2, 2)]), /quicksand (covers|in)/)).toBe(false));
  it("quicksand never covers the road or a trail", () => {
    expect(has(desert([zone("quicksand", 2, 10, 2, 2)]), /zone 0: quicksand covers the road at 2,10/)).toBe(true);
    expect(has(desert([zone("quicksand", 5, 15)]), /zone 0: quicksand covers the road at 5,15/)).toBe(true);
  });
  it("no quicksand in a boss arena", () => {
    const boss = { ...BASE.arenas[0]!, waves: [[{ enemy: "sandTyrant" as const, count: 1 }]] };
    const def = { ...desert([zone("quicksand", 14, 7)]), arenas: [boss, BASE.arenas[1]!, BASE.arenas[2]!] };
    expect(has(def, /zone 0: quicksand in a boss arena/)).toBe(true);
  });

  const crypt = (zones: Zone[]): LevelDef => ({ ...FOREST, biome: "sunkenCrypt", zones });
  it("grasping hands may lie across the road: they are warned and a dash breaks free", () => {
    expect(has(crypt([zone("grasp", 1, 10, 3, 2)]), /hazard zones cut the way|grasp (in|beside)/)).toBe(false);
  });
  it("no grasp beside a gate", () => expect(has(crypt([zone("grasp", 11, 5)]), /zone 0: grasp beside the gate at 12,5/)).toBe(true));
  it("no grasp in a boss arena", () => {
    const boss = { ...BASE.arenas[0]!, waves: [[{ enemy: "boneLich" as const, count: 1 }]] };
    const def = { ...crypt([zone("grasp", 17, 3, 1, 6)]), arenas: [boss, BASE.arenas[1]!, BASE.arenas[2]!] };
    expect(has(def, /zone 0: grasp in a boss arena/)).toBe(true);
    expect(has(def, /hazard zones cut the way/)).toBe(true);
  });
});
