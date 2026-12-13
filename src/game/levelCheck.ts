import { BOSSES } from "../config/enemies";
import { BIOMES, biomeOf } from "../data/levels";
import { MODELS, type ModelName } from "../stack/models";
import type { LevelDef, LevelMap, Rect } from "../types/level";
import type { ZoneDef, ZoneKind } from "../types/status";
import { isWalkableChar, MAIN_ROUTE, parseLevel, SIDE_ROUTE, TILE_SIZE } from "./levelMap";

// The level design rules R1-R10, as numbers. Balance numbers live in src/config; these are level-design limits.
const ROUTE_MAX = 220;
const MAX_FILL = 0.55;
const MAX_STEPS_FROM_ROUTE = 5;
/** The shortest way from P to G, gates open, must be at least this share of the route: no skipping the road over grass. */
const MIN_DETOUR = 0.95;
/** Ground this many steps from every route or trail is "deep"; a connected patch of it larger than POCKET_MAX is a dead meadow. */
const POCKET_DEPTH = 3;
const POCKET_MAX = 12;
/** Solid tiles (pillars, rocks, pits) an arena needs inside, not on the outer band of its floor. */
const MIN_COVER = 4;
/** Every level needs one arena at least this big (inner tiles). */
const LARGE_ARENA = { w: 18, h: 10 };
/** Route tiles between two fights (or between P, a fight and G) at most; with a chest on the way, MAX_BEAT_GAP. */
const MAX_FIGHT_GAP = 60;
const MAX_BEAT_GAP = 40;
/** Route tiles before the first gate, so the player walks a little first. */
const MIN_LEAD = 12;
/** A forest level shows a landmark at least this often along the route. */
const LANDMARK_SPACING = 40;
/** A pine (`#`) never touches the road; a tall elder tree stays this far from it. */
const ELDER_CLEARANCE = 3;
const MAX_STACKED = 260;
const MIN_CHESTS = 1;
const MAX_CHESTS = 3;
const GATE_CLEARANCE = 3;
const CANOPY_CLEARANCE = 3;
const LANDMARK_RANGE = 3;
const MIN_SPAWNS = 2;
const SOLID = "#o~%";
/** In a biome with an ambient status, one of its relief zones (the peaks' campfire) lies on the road at most this many tiles before each required gate. */
const CAMPFIRE_GAP = 24;
/** The prop a zone kind is drawn around. */
const ZONE_PROPS: Partial<Record<ZoneKind, ModelName>> = { campfire: "campfire", brazierFire: "brazier", oasis: "well", shade: "awning", lantern: "lantern" };
/** Tiles no zone may cover: spawns, P, G and gates. */
const NO_ZONE = "EPGDd";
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

/**
 * Shortest route length and turn count asked of a level, by its place in its biome: the first three are short,
 * the biome's last (its boss) needs little road, and a biome of one level (the castle) is a single hall.
 */
function demands(def: LevelDef): { length: number; turns: number } {
  const { levels } = BIOMES.find((b) => b.levels.some((l) => l.id === def.id)) ?? biomeOf(def.biome);
  const n = levels.findIndex((l) => l.id === def.id) + 1;
  if (levels.length === 1) return { length: 25, turns: 2 };
  return { length: n === levels.length ? 25 : n <= 3 ? 45 : 60, turns: 4 };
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
  const open = where(isWalkableChar);
  const fromP = flood([start], () => false);

  // Rule 4: closing an arena's gates must cut P from G, over grass as much as over path tiles.
  const required = map.arenas.filter((a) => !a.optional);
  for (const a of required) {
    const shut = new Set(a.gates.map((g) => key(g.tx, g.ty)));
    if (flood([start], (tx, ty) => shut.has(key(tx, ty))).has(key(goal.tx, goal.ty))) {
      out.push(`arena ${a.index} can be bypassed`);
    }
  }
  if (chainOk) {
    const spot = (tx: number, ty: number): number => chain.findIndex((p) => p.tx === tx && p.ty === ty);
    const gateSpan = (a: { gates: Pos[] }): [number, number] => {
      const at = a.gates.map((g) => spot(g.tx, g.ty));
      return [Math.min(...at), Math.max(...at)];
    };
    const spans = required.map(gateSpan);
    // Every gate of an arena comes before every gate of the next one.
    spans.forEach(([lo], i) => {
      if (i > 0 && lo <= spans[i - 1]![1]) out.push(`arena order: arena ${required[i]!.index} comes before arena ${required[i - 1]!.index} along the route`);
    });
    const steps = fromP.get(key(goal.tx, goal.ty)) ?? 0;
    if (steps < MIN_DETOUR * (chain.length - 1)) out.push(`shortcut: G is ${steps} steps from P but the route is ${chain.length - 1}`);

    // Rhythm: a fight or a chest never more than a stretch away.
    const joinAt = (a: Pos): number => {
      const q = around(a.tx, a.ty).find((n) => main(n.tx, n.ty));
      return q ? spot(q.tx, q.ty) : -1;
    };
    const trailJoins = where((c) => SIDE_ROUTE.includes(c))
      .flatMap((t) => (around(t.tx, t.ty).some((n) => main(n.tx, n.ty)) ? [joinAt(t)] : []));
    const last = chain.length - 1;
    const fights = [0, ...spans.flat(), last].sort((a, b) => a - b);
    const gapOf = (at: number[]): { size: number; from: number } =>
      at.slice(1).reduce((worst, v, i) => (v - at[i]! > worst.size ? { size: v - at[i]!, from: at[i]! } : worst), { size: 0, from: 0 });
    const fightGap = gapOf(fights);
    if (fightGap.size > MAX_FIGHT_GAP) out.push(`no fight for ${fightGap.size} route tiles after tile ${fightGap.from}`);
    const beatGap = gapOf([...fights, ...trailJoins].sort((a, b) => a - b));
    if (beatGap.size > MAX_BEAT_GAP) out.push(`no fight or chest for ${beatGap.size} route tiles after tile ${beatGap.from}`);
    if (spans[0] && spans[0][0] < MIN_LEAD) out.push(`first gate is ${spans[0][0]} tiles from P, needs ${MIN_LEAD}`);

    // Rule 5 and 6: length and turns of the route.
    const { length, turns } = demands(def);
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
  // Dead meadows: patches of deep ground that lead nowhere.
  const deep = new Set(open.filter((p) => (near.get(key(p.tx, p.ty)) ?? 999) >= POCKET_DEPTH && !def.arenas.some((a) => overlaps(a, { x: p.tx, y: p.ty, w: 1, h: 1 }))).map((p) => key(p.tx, p.ty)));
  const counted = new Set<number>();
  for (const k of deep) {
    if (counted.has(k)) continue;
    const patch = [...flood([{ tx: k % width, ty: Math.floor(k / width) }], (tx, ty) => !deep.has(key(tx, ty))).keys()];
    patch.forEach((v) => counted.add(v));
    if (patch.length > POCKET_MAX) out.push(`meadow of ${patch.length} tiles near ${k % width},${Math.floor(k / width)} leads nowhere`);
  }

  // Rule 8: every trail joins the route once and ends in a chest.
  const done = new Set<number>();
  for (const t of where((c) => SIDE_ROUTE.includes(c))) {
    if (done.has(key(t.tx, t.ty))) continue;
    const part = [...flood([t], (tx, ty) => !SIDE_ROUTE.includes(map.tile(tx, ty))).keys()].map((k) => ({ tx: k % width, ty: Math.floor(k / width) }));
    part.forEach((p) => done.add(key(p.tx, p.ty)));
    const joins = part.reduce((n, p) => n + around(p.tx, p.ty).filter((q) => main(q.tx, q.ty)).length, 0);
    if (!part.some((p) => map.tile(p.tx, p.ty) === "C")) out.push(`trail at ${t.tx},${t.ty} has no chest`);
    if (joins !== 1) out.push(`trail at ${t.tx},${t.ty} joins the route ${joins} times`);
    // A branch at a bend would look like the road carrying straight on.
    for (const p of part) {
      for (const q of around(p.tx, p.ty).filter((n) => main(n.tx, n.ty))) {
        const i = chain.findIndex((c) => c.tx === q.tx && c.ty === q.ty);
        const before = chain[i - 1];
        const after = chain[i + 1];
        if (chainOk && (!before || !after || after.tx - q.tx !== q.tx - before.tx || after.ty - q.ty !== q.ty - before.ty)) {
          out.push(`trail at ${t.tx},${t.ty} leaves the route at a bend, ${q.tx},${q.ty}`);
        }
      }
    }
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
    const biggestWave = Math.max(0, ...a.waves.map((w) => w.reduce((n, e) => n + e.count, 0)));
    const needSpawns = Math.max(MIN_SPAWNS, Math.ceil(biggestWave / 2));
    if (spawns.length < needSpawns) fail(`needs at least ${needSpawns} E, has ${spawns.length}`);
    for (const s of spawns) if (!fromP.has(key(s.tx, s.ty))) fail(`E at ${s.tx},${s.ty} is walled in`);
    for (const g of a.gates) {
      if (!around(g.tx, g.ty).some((n) => rectDistance(inner, n.tx, n.ty) === 0 && isWalkableChar(map.tile(n.tx, n.ty)))) {
        fail(`gate at ${g.tx},${g.ty} does not open onto the floor`);
      }
    }
    // The wall beside a gate stays wall: a chasm notch there looks like a gap in the ring.
    for (const g of a.gates) {
      const notch = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => map.tile(g.tx + dx, g.ty + dy) === "~" && rectDistance(rect, g.tx + dx, g.ty + dy) === 0));
      if (notch) fail(`chasm beside the gate at ${g.tx},${g.ty}`);
    }
    // Rocks, not pines, flank a gate, so the closed gate reads as a gate.
    for (const g of a.gates) {
      if (around(g.tx, g.ty).some((n) => map.tile(n.tx, n.ty) === "#")) fail(`tree wall beside the gate at ${g.tx},${g.ty}`);
    }
    const core: Rect = { x: inner.x + 1, y: inner.y + 1, w: inner.w - 2, h: inner.h - 2 };
    const cover = cells.filter(({ tx, ty, c }) => SOLID.includes(c) && rectDistance(core, tx, ty) === 0).length;
    if (cover < MIN_COVER) fail(`only ${cover} cover tiles inside, needs ${MIN_COVER}`);
    for (const s of spawns) {
      // Manhattan distance, in tiles.
      if (a.gates.some((g) => Math.abs(g.tx - s.tx) + Math.abs(g.ty - s.ty) < GATE_CLEARANCE)) {
        fail(`E at ${s.tx},${s.ty} is within ${GATE_CLEARANCE} tiles of a gate`);
      }
    }
    if (a.waves.length === 0 || a.waves.some((w) => w.length === 0 || w.some((e) => e.count < 1))) fail("waves are empty");
    for (const b of map.arenas.slice(a.index + 1)) if (overlaps(rect, b.rect)) out.push(`arena ${b.index} overlaps arena ${a.index}`);
  }

  if (!map.arenas.some((a) => !a.optional && a.inner.w >= LARGE_ARENA.w && a.inner.h >= LARGE_ARENA.h)) {
    out.push(`no arena is ${LARGE_ARENA.w}x${LARGE_ARENA.h} or larger`);
  }

  // Rule 10: chests.
  if (chests.length < MIN_CHESTS || chests.length > MAX_CHESTS) out.push(`chests: found ${chests.length}, expected ${MIN_CHESTS}..${MAX_CHESTS}`);

  // Rule 11: props.
  def.props.forEach((p, i) => {
    if (!(p.model in MODELS)) out.push(`prop ${i}: unknown model "${p.model}"`);
    if (!inMap(p.tx, p.ty)) out.push(`prop ${i}: ${p.tx},${p.ty} is outside the map`);
    else if (ON_ROUTE.includes(map.tile(p.tx, p.ty))) out.push(`prop ${i} sits on the route or a spawn at ${p.tx},${p.ty}`);
  });
  const everyGate = map.arenas.flatMap((a) => a.gates);
  def.props.forEach((p, i) => {
    const g = everyGate.find((q) => Math.max(Math.abs(q.tx - p.tx), Math.abs(q.ty - p.ty)) <= 1);
    if (g) out.push(`prop ${i} is next to the gate at ${g.tx},${g.ty}`);
    if (p.model === "elderTree") {
      const d = Math.min(...lane.map((l) => Math.max(Math.abs(l.tx - p.tx), Math.abs(l.ty - p.ty))));
      if (d < ELDER_CLEARANCE) out.push(`elderTree at ${p.tx},${p.ty} is ${d} tiles from the road, needs ${ELDER_CLEARANCE}`);
    }
  });
  const propAt = new Set(def.props.map((p) => key(p.tx, p.ty)));
  if (def.props.length > 0) out.push(...reach((tx, ty) => propAt.has(key(tx, ty))).map((m) => `a prop blocks: ${m}`));
  if (biomeOf(def.biome).landmarks) {
    const landmarks = def.props.filter((p) => p.landmark);
    const beside = (l: Pos): boolean => landmarks.some((p) => Math.max(Math.abs(l.tx - p.tx), Math.abs(l.ty - p.ty)) <= LANDMARK_RANGE);
    if (!lane.some(beside)) out.push("no landmark near the route");
    else if (chainOk) {
      // A stretch inside an arena does not count as walking: the arena is the landmark there.
      const walked = chain.reduce<number[]>((sum, l, i) => [...sum, (sum[i - 1] ?? 0) + (def.arenas.some((a) => overlaps(a, { x: l.tx, y: l.ty, w: 1, h: 1 })) ? 0 : 1)], []);
      const stops = [0, ...chain.flatMap((l, i) => (beside(l) ? [i] : [])), chain.length - 1];
      const gap = stops.slice(1).reduce((worst, v, i) => Math.max(worst, walked[v]! - walked[stops[i]!]!), 0);
      if (gap > LANDMARK_SPACING) out.push(`no landmark near the route for ${gap} tiles`);
    }
  }

  // Rule 12: canopy.
  def.canopy.forEach((c, i) => {
    map.arenas.forEach((a) => overlaps(c, a.rect) && out.push(`canopy ${i} covers arena ${a.index}`));
    const road = lane.find((l) => rectDistance(c, l.tx, l.ty) <= 1);
    if (road) out.push(`canopy ${i} covers the road at ${road.tx},${road.ty}`);
    for (const [name, p] of [["P", start], ["G", goal]] as const) {
      if (rectDistance(c, p.tx, p.ty) < CANOPY_CLEARANCE) out.push(`canopy ${i} is within ${CANOPY_CLEARANCE} tiles of ${name}`);
    }
  });

  // Pines keep two tiles off the road; some biomes (the castle, the snow) have no flowers.
  const pine = where((c) => c === "#").find((p) => lane.some((l) => Math.max(Math.abs(l.tx - p.tx), Math.abs(l.ty - p.ty)) <= 1));
  if (pine) out.push(`pine at ${pine.tx},${pine.ty} touches the road`);
  if (!biomeOf(def.biome).flowers) {
    const flower = where((c) => c === ",")[0];
    if (flower) out.push(`flower at ${flower.tx},${flower.ty} in the ${biomeOf(def.biome).name}`);
  }

  // Rule 14: zones. A hazard is always telegraphed by its art; it must also never be the only way through.
  const biome = biomeOf(def.biome);
  const zones = def.zones ?? [];
  const within = (z: Rect, tx: number, ty: number): boolean => rectDistance(z, tx, ty) === 0;
  zones.forEach((z, i) => {
    if (!biome.zones.includes(z.kind)) out.push(`zone ${i}: ${z.kind} is not allowed in the ${biome.name}`);
    const taken = cells.find((c) => NO_ZONE.includes(c.c) && within(z, c.tx, c.ty));
    if (taken) out.push(`zone ${i}: covers ${taken.c} at ${taken.tx},${taken.ty}`);
    const model = ZONE_PROPS[z.kind];
    if (model && !def.props.some((p) => p.model === model && within(z, p.tx, p.ty))) out.push(`zone ${i}: ${z.kind} has no ${model}`);
  });
  // Ice only slides and hands are warned and dashed out of, so both may lie across the road, except inside a boss fight.
  const bossFloors = map.arenas.filter((a) => a.waves.some((w) => w.some((e) => e.enemy in BOSSES))).map((a) => a.inner);
  const harms = (z: ZoneDef, tx: number, ty: number): boolean =>
    !biome.relief.includes(z.kind) && within(z, tx, ty) && ((z.kind !== "icePatch" && z.kind !== "grasp") || bossFloors.some((f) => within(f, tx, ty)));
  // Quicksand is warned by its art but never taxes the road or a trail, and never traps in a boss fight.
  zones.forEach((z, i) => {
    if (z.kind !== "quicksand") return;
    const road = cells.find((c) => (MAIN_ROUTE + SIDE_ROUTE).includes(c.c) && within(z, c.tx, c.ty));
    if (road) out.push(`zone ${i}: quicksand covers the road at ${road.tx},${road.ty}`);
    if (bossFloors.some((f) => overlaps(f, z))) out.push(`zone ${i}: quicksand in a boss arena`);
  });
  // Hands never root a hero in a gateway or in a boss fight.
  zones.forEach((z, i) => {
    if (z.kind !== "grasp") return;
    const gate = map.arenas.flatMap((a) => a.gates).find((g) => overlaps(z, { x: g.tx - 1, y: g.ty - 1, w: 3, h: 3 }));
    if (gate) out.push(`zone ${i}: grasp beside the gate at ${gate.tx},${gate.ty}`);
    if (bossFloors.some((f) => overlaps(f, z))) out.push(`zone ${i}: grasp in a boss arena`);
  });
  if (!flood([start], (tx, ty) => zones.some((z) => harms(z, tx, ty))).has(key(goal.tx, goal.ty))) out.push("hazard zones cut the way from P to G");
  if (biome.ambient && chainOk) {
    const shelters = zones.filter((z) => biome.relief.includes(z.kind));
    for (const a of required) {
      const gate = Math.min(...a.gates.map((g) => chain.findIndex((p) => p.tx === g.tx && p.ty === g.ty)));
      const warm = chain.slice(Math.max(0, gate - CAMPFIRE_GAP), gate).some((p) => shelters.some((z) => within(z, p.tx, p.ty)));
      if (!warm) out.push(`arena ${a.index}: no ${biome.relief.join(" or ")} in the ${CAMPFIRE_GAP} route tiles before its gate`);
    }
  }

  // Rule 13: the stack-sprite budget; the same test levelLayers uses to decide which trees and rocks are drawn.
  const stacked =
    where((c) => c === "#" || c === "o").filter((p) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => isWalkableChar(map.tile(p.tx + dx, p.ty + dy))))).length +
    def.props.length;
  if (stacked > MAX_STACKED) out.push(`${stacked} stacked sprites > ${MAX_STACKED}`);
  return out;
}
