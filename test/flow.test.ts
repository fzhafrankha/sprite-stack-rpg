import { describe, expect, it } from "vitest";
import { CUTSCENES } from "../src/data/cutscenes";
import { biomeAt, LEVELS } from "../src/data/levels";
import { isNewGame, kidnapAfter, LAST_LEVEL, next, trackFor } from "../src/flow/flow";
import { KeyGuard } from "../src/flow/keyGuard";
import type { LevelResult, Screen } from "../src/types/flow";
import type { SaveData } from "../src/types/shared";

const result: LevelResult = { coins: 5, chests: 1, chestsTotal: 1, timeMs: 60_000, firstClear: true };
const replay: LevelResult = { ...result, firstClear: false };

/** Inline fixture: only what the flow reads. */
function saveWith(unlocked: number, cleared = 0, finished = false): SaveData {
  return {
    progress: { unlocked, cleared: Array.from({ length: cleared }, () => "forest-01"), chests: {}, finished },
  } as SaveData;
}
const fresh = saveWith(1);
const midgame = saveWith(2, 1);
const done = saveWith(LAST_LEVEL + 1, LAST_LEVEL, true);
/** Indexes of the boss levels that end a biome: the Giant's, the Tyrant's and the Lich's. */
const GIANT = LEVELS.findIndex((l) => l.id === "peaks-20");
const TYRANT = LEVELS.findIndex((l) => l.id === "desert-20");
const LICH = LAST_LEVEL - 1;

describe("next: play and map", () => {
  it("starts a new game with the opening scene, then the map", () => {
    expect(next({ kind: "title" }, { type: "play" }, fresh)).toEqual({
      kind: "cutscene",
      id: "opening",
      then: { kind: "map" },
    });
    expect(isNewGame(midgame)).toBe(false);
    expect(isNewGame(saveWith(1, 0, true))).toBe(false);
  });

  it("continues on the map", () => {
    expect(next({ kind: "title" }, { type: "play" }, midgame)).toEqual({ kind: "map" });
    expect(next({ kind: "map" }, { type: "pick", level: 0 }, midgame)).toEqual({ kind: "level", level: 0 });
  });

  it("never enters a locked level", () => {
    expect(next({ kind: "map" }, { type: "pick", level: 2 }, midgame)).toEqual({ kind: "map" });
    expect(next({ kind: "map" }, { type: "pick", level: LAST_LEVEL + 1 }, done)).toEqual({ kind: "map" });
    expect(next({ kind: "map" }, { type: "pick", level: -1 }, done)).toEqual({ kind: "map" });
  });
});

describe("next: winning", () => {
  const won = (n: number, r: LevelResult = result): Screen => next({ kind: "level", level: n }, { type: "won", result: r }, done);

  it("plays kidnap2 after level 1, then rotates 3, 1, 2, ...", () => {
    expect([0, 1, 2, 3, 4, 5, 12, 13].map((n) => kidnapAfter(n))).toEqual([
      "kidnap2", "kidnap3", "kidnap1", "kidnap2", "kidnap3", "kidnap1", "kidnap2", "kidnap3",
    ]);
  });

  it("shows the scene, then the results", () => {
    for (let n = 0; n < 14; n++) {
      expect(won(n)).toEqual({
        kind: "cutscene",
        id: kidnapAfter(n),
        then: { kind: "results", level: n, result },
      });
    }
  });

  it("walks to the peaks after level 15, to the desert after the Giant, to the crypt after the Tyrant and to the castle after the Lich", () => {
    expect(won(14)).toEqual({ kind: "cutscene", id: "toPeaks", then: { kind: "results", level: 14, result } });
    expect(won(GIANT)).toEqual({ kind: "cutscene", id: "toDesert", then: { kind: "results", level: GIANT, result } });
    expect(won(TYRANT)).toEqual({ kind: "cutscene", id: "toCrypt", then: { kind: "results", level: TYRANT, result } });
    expect(won(LICH)).toEqual({ kind: "cutscene", id: "toCastle", then: { kind: "results", level: LICH, result } });
    expect(won(15)).toEqual({ kind: "cutscene", id: kidnapAfter(15), then: { kind: "results", level: 15, result } });
  });

  it("shows a scene set in the biome of the level just won", () => {
    for (let n = 0; n < LAST_LEVEL; n++) expect(CUTSCENES[kidnapAfter(n)!].biome, `level ${n}`).toBe(biomeAt(n).id);
    expect(biomeAt(15).kidnaps).toContain(kidnapAfter(15));
    expect(kidnapAfter(LAST_LEVEL)).toBeUndefined();
  });

  it("the castle ends the story, then the ending screen", () => {
    expect(won(LAST_LEVEL)).toEqual({ kind: "cutscene", id: "ending", then: { kind: "ending" } });
  });

  it("a replay skips the story and shows the results", () => {
    expect(won(3, replay)).toEqual({ kind: "results", level: 3, result: replay });
    expect(won(LAST_LEVEL, replay)).toEqual({ kind: "results", level: LAST_LEVEL, result: replay });
  });

  it("the scene hands over to its next screen, and the ending returns to the title", () => {
    const scene = won(0);
    const results = next(scene, { type: "done" }, done);
    expect(results.kind).toBe("results");
    expect(next({ kind: "ending" }, { type: "done" }, done)).toEqual({ kind: "title" });
  });
});

describe("next: results, dead, shop, settings", () => {
  it("goes on to the next level only when it is open", () => {
    const results: Screen = { kind: "results", level: 0, result };
    expect(next(results, { type: "next" }, midgame)).toEqual({ kind: "level", level: 1 });
    expect(next({ kind: "results", level: 1, result }, { type: "next" }, midgame)).toEqual({ kind: "map" });
    expect(next({ kind: "results", level: LAST_LEVEL, result }, { type: "next" }, done)).toEqual({ kind: "map" });
  });

  it("unlocks the level after a first clear: the peaks follow level 15", () => {
    const afterKing = saveWith(16, 15);
    expect(next({ kind: "results", level: 14, result }, { type: "next" }, afterKing)).toEqual({ kind: "level", level: 15 });
  });

  it("a death offers retry, shop and map", () => {
    const dead = next({ kind: "level", level: 1 }, { type: "died", result }, midgame);
    expect(dead).toEqual({ kind: "dead", level: 1, result });
    expect(next(dead, { type: "retry" }, midgame)).toEqual({ kind: "level", level: 1 });
    expect(next(dead, { type: "back" }, midgame)).toEqual({ kind: "map" });
    const shop = next(dead, { type: "shop" }, midgame);
    expect(shop).toEqual({ kind: "shop", back: dead });
    expect(next(shop, { type: "back" }, midgame)).toBe(dead);
  });

  it("settings return to where they were opened; back leaves the map for the title", () => {
    expect(next(next({ kind: "map" }, { type: "settings" }, midgame), { type: "back" }, midgame)).toEqual({ kind: "map" });
    expect(next({ kind: "map" }, { type: "back" }, midgame)).toEqual({ kind: "title" });
    expect(next({ kind: "title" }, { type: "back" }, midgame)).toEqual({ kind: "title" });
  });

  it("ignores events that do not fit the screen", () => {
    const title: Screen = { kind: "title" };
    expect(next(title, { type: "won", result }, done)).toBe(title);
    expect(next(title, { type: "died", result }, done)).toBe(title);
    expect(next(title, { type: "retry" }, done)).toBe(title);
    expect(next(title, { type: "done" }, done)).toBe(title);
  });
});

describe("trackFor", () => {
  it("picks a song per place", () => {
    expect(trackFor({ kind: "title" })).toBe("title");
    expect(trackFor({ kind: "map" })).toBe("title");
    expect(trackFor({ kind: "level", level: 0 })).toBe("forest");
    expect(trackFor({ kind: "level", level: 13 })).toBe("forest");
    expect(trackFor({ kind: "level", level: 14 })).toBe("forest");
    expect(trackFor({ kind: "level", level: 15 })).toBe("peaks");
    expect(trackFor({ kind: "level", level: GIANT })).toBe("peaks");
    expect(trackFor({ kind: "level", level: TYRANT })).toBe("desert");
    expect(trackFor({ kind: "level", level: LICH })).toBe("crypt");
    expect(trackFor({ kind: "level", level: LAST_LEVEL })).toBe("castle");
    expect(trackFor({ kind: "cutscene", id: "toPeaks", then: { kind: "map" } })).toBe("peaks");
    expect(trackFor({ kind: "cutscene", id: "toCastle", then: { kind: "map" } })).toBe("castle");
    expect(trackFor({ kind: "ending" })).toBe("ending");
    expect(trackFor({ kind: "cutscene", id: "ending", then: { kind: "ending" } })).toBe("ending");
  });

  it("keeps the music through a kidnap scene, and settings follow the screen under them", () => {
    expect(trackFor({ kind: "cutscene", id: "kidnap2", then: { kind: "map" } })).toBeNull();
    expect(trackFor({ kind: "settings", back: { kind: "map" } })).toBe("title");
    expect(trackFor({ kind: "shop", back: { kind: "dead", level: 14, result } })).toBe("title");
  });
});

describe("KeyGuard", () => {
  it("lets script and pointer clicks through, always", () => {
    const guard = new KeyGuard();
    guard.keydown("Space");
    guard.arm();
    expect(guard.blocks(1)).toBe(false);
    expect(guard.blocks(2)).toBe(false);
  });

  it("lets a keyboard click through when no key was held as the screen appeared", () => {
    const guard = new KeyGuard();
    guard.arm();
    guard.keydown("Enter");
    expect(guard.blocks(0)).toBe(false);
  });

  it("holds back keyboard clicks while a carried key is down, and the click right after its release", () => {
    const guard = new KeyGuard();
    guard.keydown("Space");
    guard.arm();
    expect(guard.blocks(0)).toBe(true);
    guard.keyup("Space");
    // Space clicks on keyup, in the same task.
    expect(guard.blocks(0)).toBe(true);
    guard.settle();
    expect(guard.blocks(0)).toBe(false);
  });

  it("is rearmed by the next screen, and a key pressed after a screen appeared is not carried", () => {
    const guard = new KeyGuard();
    guard.arm();
    guard.keydown("Enter");
    guard.arm();
    expect(guard.blocks(0)).toBe(true);
    guard.keyup("Enter");
    guard.settle();
    expect(guard.blocks(0)).toBe(false);
  });

  it("forgets everything on clear", () => {
    const guard = new KeyGuard();
    guard.keydown("Space");
    guard.arm();
    guard.clear();
    expect(guard.blocks(0)).toBe(false);
  });
});
