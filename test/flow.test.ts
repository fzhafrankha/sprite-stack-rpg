import { describe, expect, it } from "vitest";
import { next } from "../src/flow/flow";
import { DEFAULT_SAVE } from "../src/save/save";
import type { LevelResult, Screen } from "../src/types/flow";

const result: LevelResult = { coins: 5, chests: 1, chestsTotal: 1, timeMs: 60_000, firstClear: true };
const save = { ...DEFAULT_SAVE, progress: { ...DEFAULT_SAVE.progress, unlocked: 2 } };

describe("next", () => {
  it("goes title, map, level, results, next level", () => {
    const map = next({ kind: "title" }, { type: "play" }, save);
    const level = next(map, { type: "pick", level: 0 }, save);
    const results = next(level, { type: "won", result }, save);
    expect([map, level, results]).toEqual([{ kind: "map" }, { kind: "level", level: 0 }, { kind: "results", level: 0, result }]);
    expect(next(results, { type: "next" }, save)).toEqual({ kind: "level", level: 1 });
  });

  it("never enters a locked level", () => {
    expect(next({ kind: "map" }, { type: "pick", level: 2 }, save)).toEqual({ kind: "map" });
    expect(next({ kind: "results", level: 1, result }, { type: "next" }, save)).toEqual({ kind: "map" });
  });

  it("retries after a death and comes back from shop and settings", () => {
    const dead = next({ kind: "level", level: 1 }, { type: "died", result }, save);
    expect(next(dead, { type: "retry" }, save)).toEqual({ kind: "level", level: 1 });
    const shop: Screen = next(dead, { type: "shop" }, save);
    expect(next(shop, { type: "back" }, save)).toBe(dead);
    expect(next(next({ kind: "map" }, { type: "settings" }, save), { type: "back" }, save)).toEqual({ kind: "map" });
  });
});
