import { describe, expect, it } from "vitest";
import { level01 } from "../src/data/levels/level01";
import { parseLevel, TILE_SIZE, WaveRunner, type LevelDef } from "../src/game/level";

const def: LevelDef = { id: "t", tiles: ["###", "#P#", "#E#", "###"], waves: [[{ enemy: "grunt", count: 2 }]] };

describe("parseLevel", () => {
  it("parses tiles", () => {
    const l = parseLevel(def);
    expect([l.width, l.height, l.solid(0, 0), l.solid(1, 1), l.solid(-1, 0)]).toEqual([3, 4, true, false, true]);
    expect(l.start).toEqual({ x: 24, y: 24 });
    expect(l.spawns).toEqual([{ x: 24, y: 40 }]);
  });

  it("rejects a map without a start", () => {
    expect(() => parseLevel({ ...def, tiles: ["#E#"] })).toThrow(/P/);
  });

  it.each<[string, Partial<LevelDef>, RegExp]>([
    ["two starts", { tiles: ["PPE"] }, /P/],
    ["uneven rows", { tiles: ["PE", "#"] }, /length/],
    ["an unknown character", { tiles: ["PE?"] }, /unknown/],
    ["no spawn point", { tiles: ["P."] }, /E/],
    ["no waves", { waves: [] }, /wave/],
    ["an empty wave", { waves: [[]] }, /wave/],
    ["a zero count", { waves: [[{ enemy: "grunt", count: 0 }]] }, /wave/],
  ])("rejects %s", (_name, patch, message) => {
    expect(() => parseLevel({ ...def, ...patch })).toThrow(message);
  });
});

describe("WaveRunner", () => {
  it("runs waves only after the previous one dies", () => {
    const w = new WaveRunner(def.waves);
    expect(w.next(0)).toEqual(["grunt", "grunt"]);
    expect(w.next(1)).toBeNull();
    expect(w.cleared).toBe(false);
    expect(w.next(0)).toBeNull();
    expect(w.cleared).toBe(true);
  });
});

describe("level01", () => {
  it("ships a valid level 1", () => {
    expect(() => parseLevel(level01)).not.toThrow();
  });

  it("is 30x17 with waves of 3, 4 and 5 grunts", () => {
    const l = parseLevel(level01);
    expect([l.width, l.height]).toEqual([30, 17]);
    const runner = new WaveRunner(level01.waves);
    expect([runner.next(0), runner.next(0), runner.next(0)]).toEqual(
      [3, 4, 5].map((n) => Array<string>(n).fill("grunt")),
    );
  });

  it("is walled in and every spawn point is reachable from the start", () => {
    const l = parseLevel(level01);
    const seen = new Set<string>();
    const queue = [[Math.floor(l.start.x / TILE_SIZE), Math.floor(l.start.y / TILE_SIZE)]];
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [x, y] = next;
      if (l.solid(x, y) || seen.has(`${x},${y}`)) continue;
      expect(x > 0 && y > 0 && x < l.width - 1 && y < l.height - 1).toBe(true);
      seen.add(`${x},${y}`);
      queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    for (const s of l.spawns) {
      expect(seen).toContain(`${Math.floor(s.x / TILE_SIZE)},${Math.floor(s.y / TILE_SIZE)}`);
    }
  });
});
