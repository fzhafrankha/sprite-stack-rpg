import { describe, expect, it } from "vitest";
import { ENEMIES } from "../src/config/enemies";
import { LEVELS } from "../src/data/levels";
import { checkLevel } from "../src/game/levelCheck";
import { parseLevel, TILE_SIZE } from "../src/game/levelMap";
import type { LevelDef } from "../src/types/level";
import type { EnemyId } from "../src/types/shared";

const FOREST = LEVELS.slice(0, 15);
const enemiesOf = (l: LevelDef): EnemyId[] => l.arenas.flatMap((a) => a.waves.flatMap((w) => w.map((e) => e.enemy)));
const totalHp = (l: LevelDef): number =>
  l.arenas.reduce((sum, a) => sum + a.waves.reduce((s, w) => s + w.reduce((n, e) => n + e.count * ENEMIES[e.enemy].maxHp, 0), 0), 0);
const firstLevelWith = (enemy: EnemyId): number => LEVELS.findIndex((l) => enemiesOf(l).includes(enemy)) + 1;

/** Whether a walker on the game's own solid() can get from P to G, 4 neighbours. */
function canReachGoal(level: LevelDef, shut: number | null): boolean {
  const map = parseLevel(level);
  if (shut !== null) map.setGates(shut, true);
  const at = (v: { x: number; y: number }): [number, number] => [Math.floor(v.x / TILE_SIZE), Math.floor(v.y / TILE_SIZE)];
  const [gx, gy] = at(map.goal);
  const seen = new Set<number>();
  const queue = [at(map.start)];
  for (const [x, y] of queue) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [nx, ny] = [x + dx, y + dy];
      if (map.solid(nx, ny) || seen.has(ny * map.width + nx)) continue;
      seen.add(ny * map.width + nx);
      queue.push([nx, ny]);
    }
  }
  return seen.has(gy * map.width + gx);
}

describe("LEVELS", () => {
  it("has the sixteen levels in play order, with unique ids", () => {
    const ids = [...Array.from({ length: 15 }, (_, i) => `forest-${String(i + 1).padStart(2, "0")}`), "castle"];
    expect(LEVELS.map((l) => l.id)).toEqual(ids);
    expect(new Set(LEVELS.map((l) => l.name)).size).toBe(16);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s passes every design rule", (_id, level) => {
    expect(checkLevel(level)).toEqual([]);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s parses", (_id, level) => {
    expect(() => parseLevel(level)).not.toThrow();
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s: the goal is open at first and sealed by each required arena's gates", (_id, level) => {
    expect(canReachGoal(level, null)).toBe(true);
    level.arenas.forEach((a, i) => {
      if (!a.optional) expect(canReachGoal(level, i), `arena ${i}`).toBe(false);
    });
  });

  it("gives every level a different shape of walkable ground", () => {
    const shapes = LEVELS.map((l) => l.tiles.map((r) => [...r].map((c) => ("#~%o".includes(c) ? "." : "x")).join("")).join("\n"));
    expect(new Set(shapes).size).toBe(16);
  });

  it("puts the Goblin King only in level 15 and the Monster Lord only in the castle", () => {
    expect(LEVELS.filter((l) => enemiesOf(l).includes("goblinKing")).map((l) => l.id)).toEqual(["forest-15"]);
    const castle = LEVELS[15]!;
    expect(castle.arenas.map((a) => a.waves)).toEqual([[[{ enemy: "monsterLord", count: 1 }]]]);
    expect(LEVELS.filter((l) => enemiesOf(l).includes("monsterLord")).map((l) => l.id)).toEqual(["castle"]);
  });

  it("makes the Goblin King the whole of his wave, in an arena with a 13x12 floor", () => {
    const level = LEVELS[14]!;
    const hall = level.arenas.at(-1)!;
    expect(hall.waves).toEqual([[{ enemy: "goblinKing", count: 1 }]]);
    expect([hall.w - 2, hall.h - 2]).toEqual([13, 12]);
    expect(level.arenas.length).toBe(3);
  });

  it("brings in the goblin kinds on schedule", () => {
    expect(enemiesOf(LEVELS[0]!).every((e) => e === "grunt")).toBe(true);
    expect(enemiesOf(LEVELS[1]!).every((e) => e === "grunt")).toBe(true);
    expect(firstLevelWith("slinger")).toBe(3);
    expect(firstLevelWith("runner")).toBe(5);
    expect(firstLevelWith("brute")).toBe(7);
  });

  it("has two to four arenas in every forest level", () => {
    for (const l of FOREST) expect(l.arenas.filter((a) => !a.optional).length).toBeGreaterThanOrEqual(2);
    for (const l of FOREST) expect(l.arenas.length).toBeLessThanOrEqual(4);
  });

  it("uses cliffs and stairs in levels 4, 8 and 12, bridges in 6, 10 and 13, optional arenas in 9 and 14", () => {
    const has = (i: number, chars: string): boolean => LEVELS[i - 1]!.tiles.some((r) => [...r].some((c) => chars.includes(c)));
    for (const i of [4, 8, 12]) expect(has(i, "%") && has(i, "S")).toBe(true);
    for (const i of [6, 10, 13]) expect(has(i, "H")).toBe(true);
    for (const i of [9, 14]) expect(LEVELS[i - 1]!.arenas.some((a) => a.optional)).toBe(true);
    expect(LEVELS.filter((l) => l.arenas.some((a) => a.optional)).length).toBe(2);
  });

  it("keeps the total enemy hit points of each forest level near or above the one before", () => {
    FOREST.slice(1).forEach((l, i) => expect(totalHp(l)).toBeGreaterThanOrEqual(0.9 * totalHp(FOREST[i]!)));
  });

  it("sets the castle in the castle biome and every forest level in the cursed forest", () => {
    expect(FOREST.every((l) => l.biome === "cursedForest")).toBe(true);
    expect(LEVELS[15]!.biome).toBe("castle");
  });
});
