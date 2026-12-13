import { describe, expect, it } from "vitest";
import { LEVELS } from "../src/data/levels";
import { DEFAULT_SAVE } from "../src/save/save";
import type { SaveData } from "../src/types/shared";
import { levelName, mapPage } from "../src/ui/mapScreen";

const at = (unlocked: number): SaveData => ({ ...DEFAULT_SAVE, progress: { ...DEFAULT_SAVE.progress, unlocked } });

describe("level map pages", () => {
  it("names a level by its biome and its number there, the castle by name", () => {
    expect(levelName(0)).toBe("Cursed Forest 1");
    expect(levelName(15)).toBe("Frozen Peaks 1");
    expect(levelName(LEVELS.length - 1)).toBe("Castle");
  });

  it("opens on the page of the newest open level unless a page is asked for", () => {
    expect(mapPage({ kind: "map" }, at(1)).id).toBe("cursedForest");
    expect(mapPage({ kind: "map" }, at(16)).id).toBe("frozenPeaks");
    expect(mapPage({ kind: "map" }, at(LEVELS.length)).id).toBe("castle");
    expect(mapPage({ kind: "map", biome: "cursedForest" }, at(LEVELS.length)).id).toBe("cursedForest");
  });
});
