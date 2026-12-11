import { MODELS } from "../stack/models";
import type { LevelDef, LevelMap, Rect } from "../types/level";
import { isWalkableChar, MAIN_ROUTE, parseLevel, SIDE_ROUTE, TILE_SIZE } from "./levelMap";

// The design rules R1-R10 of the release plan, as numbers. Balance numbers live in src/config; these are level-design limits.
const ROUTE_MAX = 220;
const MAX_FILL = 0.55;
const MAX_STEPS_FROM_ROUTE = 6;
const MAX_STACKED = 260;
const MIN_CHESTS = 1;
const MAX_CHESTS = 3;
const GATE_CLEARANCE = 3;
const CANOPY_CLEARANCE = 3;
const LANDMARK_RANGE = 3;
const MIN_SPAWNS = 2;
const INNER = { minW: 8, maxW: 26, minH: 6, maxH: 13 };

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
/** Route tiles that are not part of the lane: spawn points, chests and gates are checked by their own rules. */
const ON_ROUTE = MAIN_ROUTE + SIDE_ROUTE + "E";

interface Pos {
  tx: number;
  ty: number;
}

/** Shortest route length and turn count asked of a level: forest 1-3, forest 4-14, then the finale and the castle. */
function demands(id: string): { length: number; turns: number } {
  const n = id === "castle" ? 99 : Number(id.slice(-2));
  return { length: n <= 3 ? 45 : n <= 14 ? 60 : 25, turns: n === 99 ? 2 : 4 };
}

const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Chebyshev distance from a tile to a rect, 0 when inside. */
const rectDistance = (r: Rect, tx: number, ty: number): number =>
  Math.max(r.x - tx, 0, tx - (r.x + r.w - 1), r.y - ty, 0, ty - (r.y + r.h - 1));

/** Every design rule a level breaks, as readable messages; empty when it passes. */
export function checkLevel(def: LevelDef): string[] {
  let map: LevelMap;
  try {
    map = parseLevel(def);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  const { width, height } = map;
  const out: string[] = [];
  const key = (tx: number, ty: number): number => ty * width + tx;
  const inMap = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < width && ty < height;
  const cells: (Pos & { c: string })[] = [];
  for (let ty = 0; ty < height; ty++) for (let tx = 0; tx < width; tx++) cells.push({ tx, ty, c: map.tile(tx, ty) });
  const where = (pred: (c: string) => boolean): (Pos & { c: string })[] => cells.filter(({ c }) => pred(c));
  const around = (tx: number, ty: number): Pos[] =>
    NEIGHBOURS.map(([dx, dy]) => ({ tx: tx + dx!, ty: ty + dy! })).filter((p) => inMap(p.tx, p.ty));
  const main = (tx: number, ty: number): boolean => MAIN_ROUTE.includes(map.tile(tx, ty));
  const tileOf = (v: { x: number; y: number }): Pos => ({ tx: Math.floor(v.x / TILE_SIZE), ty: Math.floor(v.y / TILE_SIZE) });

  /** Breadth-first distances in steps over open ground, 4 neighbours. Grass counts as ground, not only path tiles. */
  const flood = (from: Pos[], blocked: (tx: number, ty: number) => boolean): Map<number, number> => {
    const dist = new Map<number, number>(from.map((p) => [key(p.tx, p.ty), 0]));
    const queue = [...from];
    for (const p of queue) {
      for (const n of around(p.tx, p.ty)) {
        if (dist.has(key(n.tx, n.ty)) || !isWalkableChar(map.tile(n.tx, n.ty)) || blocked(n.tx, n.ty)) continue;
        dist.set(key(n.tx, n.ty), dist.get(key(p.tx, p.ty))! + 1);
        queue.push(n);
      }
    }
    return dist;
  };
  const start = tileOf(map.start);
  const goal = tileOf(map.goal);
  const chests = map.chests.map(tileOf);

  // Rule 2: the main route is one simple chain P -> G.
  const lane = where((c) => MAIN_ROUTE.includes(c));
  for (const { tx, ty, c } of lane) {
    const degree = around(tx, ty).filter((p) => main(p.tx, p.ty)).length;
    const want = c === "P" || c === "G" ? 1 : 2;
    if (degree > want) out.push(`route forks at ${tx},${ty}`);
    else if (degree < want) out.push(`route broken at ${tx},${ty}`);
  }
  const chain: Pos[] = [start];
  if (out.length === 0) {
    let prev = -1;
    for (let at = start; ; ) {
      const next = around(at.tx, at.ty).find((p) => main(p.tx, p.ty) && key(p.tx, p.ty) !== prev);
      if (!next) break;
      prev = key(at.tx, at.ty);
      at = next;
      chain.push(at);
    }
    if (chain.length !== lane.length) out.push(`route broken: ${lane.length - chain.length} route tiles are not on the P to G chain`);
  }
  const chainOk = out.length === 0;

  // Rule 3 and 10: with every gate open the goal and every chest can be reached.
  const reach = (blocked: (tx: number, ty: number) => boolean): string[] => {
    const seen = flood([start], blocked);
    return [
      ...(seen.has(key(goal.tx, goal.ty)) ? [] : ["goal unreachable"]),
      ...chests.filter((p) => !seen.has(key(p.tx, p.ty))).map((p) => `chests: chest at ${p.tx},${p.ty} is unreachable`),
    ];
  };
  out.push(...reach(() => false));

  // Rule 4: closing an arena's gates must cut P from G, over grass as much as over path tiles.
  const required = map.arenas.filter((a) => !a.optional);
  for (const a of required) {
    const shut = new Set(a.gates.map((g) => key(g.tx, g.ty)));
    if (flood([start], (tx, ty) => shut.has(key(tx, ty))).has(key(goal.tx, goal.ty))) {
      out.push(`arena ${a.index} can be bypassed`);
    }
  }
  if (chainOk) {
    const order = required.map((a) => Math.min(...a.gates.map((g) => chain.findIndex((p) => p.tx === g.tx && p.ty === g.ty))));
    order.forEach((at, i) => {
      if (i > 0 && at < order[i - 1]!) out.push(`arena order: arena ${required[i]!.index} comes before arena ${required[i - 1]!.index} along the route`);
    });

    // Rule 5 and 6: length and turns of the route.
    const { length, turns } = demands(def.id);
    if (chain.length < length) out.push(`route length ${chain.length} < ${length}`);
    if (chain.length > ROUTE_MAX) out.push(`route length ${chain.length} > ${ROUTE_MAX}`);
    const bends = chain.filter((p, i) => {
      const before = chain[i - 1];
      const after = chain[i + 1];
      return before && after && after.tx - p.tx !== p.tx - before.tx;
    }).length;
    if (bends < turns) out.push(`route has ${bends} turns, needs ${turns}`);
  }

  // Rule 6: not a box.
  const open = where(isWalkableChar);
  const xs = open.map((p) => p.tx);
  const ys = open.map((p) => p.ty);
  const box = (Math.max(...xs) - Math.min(...xs) + 1) * (Math.max(...ys) - Math.min(...ys) + 1);
  if (open.length / box > MAX_FILL) out.push(`ground fills ${(open.length / box).toFixed(2)} of its bounds, max ${MAX_FILL}`);

  // Rule 7: no wide meadows; ground is near a route or trail, or inside an arena.
  const lanes = where((c) => MAIN_ROUTE.includes(c) || SIDE_ROUTE.includes(c));
  const near = flood(lanes, () => false);
  const far = open
    .filter((p) => !def.arenas.some((a) => overlaps(a, { x: p.tx, y: p.ty, w: 1, h: 1 })))
    .map((p) => ({ ...p, steps: near.get(key(p.tx, p.ty)) ?? 999 }))
    .sort((a, b) => b.steps - a.steps)[0];
  if (far && far.steps > MAX_STEPS_FROM_ROUTE) out.push(`${far.tx},${far.ty} is ${far.steps} steps from any route`);

  // Rule 8: every trail joins the route once and ends in a chest.
  const done = new Set<number>();
  for (const t of where((c) => SIDE_ROUTE.includes(c))) {
    if (done.has(key(t.tx, t.ty))) continue;
    const part = [...flood([t], (tx, ty) => !SIDE_ROUTE.includes(map.tile(tx, ty))).keys()].map((k) => ({ tx: k % width, ty: Math.floor(k / width) }));
    part.forEach((p) => done.add(key(p.tx, p.ty)));
    const joins = part.reduce((n, p) => n + around(p.tx, p.ty).filter((q) => main(q.tx, q.ty)).length, 0);
    if (!part.some((p) => map.tile(p.tx, p.ty) === "C")) out.push(`trail at ${t.tx},${t.ty} has no chest`);
    if (joins !== 1) out.push(`trail at ${t.tx},${t.ty} joins the route ${joins} times`);
  }

  // Rule 9: arenas.
  const spawnAt = where((c) => c === "E");
  const ringGates = new Set(map.arenas.flatMap((a) => a.gates.map((g) => key(g.tx, g.ty))));
  for (const g of where((c) => c === "D" || c === "d")) {
    if (!ringGates.has(key(g.tx, g.ty))) out.push(`gate at ${g.tx},${g.ty} is not on an arena ring`);
  }
  for (const s of spawnAt) {
    if (!map.arenas.some((a) => rectDistance(a.inner, s.tx, s.ty) === 0)) out.push(`E at ${s.tx},${s.ty} is outside every arena`);
  }
  for (const a of map.arenas) {
    const fail = (text: string): void => void out.push(`arena ${a.index}: ${text}`);
    const { rect, inner } = a;
    if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > width || rect.y + rect.h > height) fail("rect leaves the map");
    if (inner.w < INNER.minW || inner.w > INNER.maxW || inner.h < INNER.minH || inner.h > INNER.maxH) {
      fail(`inner ${inner.w}x${inner.h} is outside ${INNER.minW}x${INNER.minH}..${INNER.maxW}x${INNER.maxH}`);
    }
    const gateChar = a.optional ? "d" : "D";
    const wanted = a.optional ? 1 : 2;
    const ring = cells.filter(({ tx, ty }) => rectDistance(rect, tx, ty) === 0 && rectDistance(inner, tx, ty) > 0);
    for (const { tx, ty, c } of ring) {
      if (isWalkableChar(c) && c !== gateChar) fail(`ring open at ${tx},${ty}`);
    }
    const gates = a.gates.filter((g) => map.tile(g.tx, g.ty) === gateChar);
    if (gates.length !== wanted || a.gates.length !== wanted) fail(`needs ${wanted} ${gateChar} gate${wanted > 1 ? "s" : ""}, has ${a.gates.length}`);
    const spawns = spawnAt.filter((s) => rectDistance(inner, s.tx, s.ty) === 0);
    if (spawns.length < MIN_SPAWNS) fail(`needs at least ${MIN_SPAWNS} E, has ${spawns.length}`);
    for (const s of spawns) {
      // Manhattan distance, in tiles.
      if (a.gates.some((g) => Math.abs(g.tx - s.tx) + Math.abs(g.ty - s.ty) < GATE_CLEARANCE)) {
        fail(`E at ${s.tx},${s.ty} is within ${GATE_CLEARANCE} tiles of a gate`);
      }
    }
    if (a.waves.length === 0 || a.waves.some((w) => w.length === 0 || w.some((e) => e.count < 1))) fail("waves are empty");
    for (const b of map.arenas.slice(a.index + 1)) if (overlaps(rect, b.rect)) out.push(`arena ${b.index} overlaps arena ${a.index}`);
  }

  // Rule 10: chests.
  if (chests.length < MIN_CHESTS || chests.length > MAX_CHESTS) out.push(`chests: found ${chests.length}, expected ${MIN_CHESTS}..${MAX_CHESTS}`);

  // Rule 11: props.
  def.props.forEach((p, i) => {
    if (!(p.model in MODELS)) out.push(`prop ${i}: unknown model "${p.model}"`);
    if (!inMap(p.tx, p.ty)) out.push(`prop ${i}: ${p.tx},${p.ty} is outside the map`);
    else if (ON_ROUTE.includes(map.tile(p.tx, p.ty))) out.push(`prop ${i} sits on the route or a spawn at ${p.tx},${p.ty}`);
  });
  const propAt = new Set(def.props.map((p) => key(p.tx, p.ty)));
  if (def.props.length > 0) out.push(...reach((tx, ty) => propAt.has(key(tx, ty))).map((m) => `a prop blocks: ${m}`));
  if (def.biome === "cursedForest" && !def.props.some((p) => p.landmark && lane.some((l) => Math.max(Math.abs(l.tx - p.tx), Math.abs(l.ty - p.ty)) <= LANDMARK_RANGE))) {
    out.push("no landmark near the route");
  }

  // Rule 12: canopy.
  def.canopy.forEach((c, i) => {
    map.arenas.forEach((a) => overlaps(c, a.rect) && out.push(`canopy ${i} covers arena ${a.index}`));
    for (const [name, p] of [["P", start], ["G", goal]] as const) {
      if (rectDistance(c, p.tx, p.ty) < CANOPY_CLEARANCE) out.push(`canopy ${i} is within ${CANOPY_CLEARANCE} tiles of ${name}`);
    }
  });

  // Rule 13: the stack-sprite budget; the same test levelLayers uses to decide which trees and rocks are drawn.
  const stacked =
    where((c) => c === "#" || c === "o").filter((p) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => isWalkableChar(map.tile(p.tx + dx, p.ty + dy))))).length +
    def.props.length;
  if (stacked > MAX_STACKED) out.push(`${stacked} stacked sprites > ${MAX_STACKED}`);
  return out;
}
