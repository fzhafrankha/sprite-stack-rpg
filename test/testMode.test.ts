import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { ACCESSORIES, ARMORS, HEROES, ITEMS, SWORDS } from "../src/config/shop";
import { TEST_MODE } from "../src/config/testMode";
import { LEVELS } from "../src/data/levels";
import { Battle, type Intent } from "../src/game/battle";
import { parseLevel, TILE_SIZE } from "../src/game/levelMap";
import { resolveHero } from "../src/game/loadout";
import { LevelRun } from "../src/game/run";
import { FrameStats, isTestMode, ownEverything, testStorage } from "../src/game/testMode";
import { DEFAULT_SAVE, loadSave, writeSave } from "../src/save/save";
import { gridOf, PILLARS } from "./helpers/grid";

const IDLE: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const KEY = "spritestack-rpg-save";

function memory(start: Record<string, string>): { data: Map<string, string>; read: string[] } & Pick<Storage, "getItem" | "setItem"> {
  const data = new Map(Object.entries(start));
  const read: string[] = [];
  return { data, read, getItem: (k) => (read.push(k), data.get(k) ?? null), setItem: (k, v) => void data.set(k, v) };
}

describe("test mode switch", () => {
  it("is on only with ?test in the URL", () => {
    expect(["?test", "?test=1", "?a=b&test"].map(isTestMode)).toEqual([true, true, true]);
    expect(["", "?testing", "?a=test"].map(isTestMode)).toEqual([false, false, false]);
  });
});

describe("test save", () => {
  it.each(['{"version":2,"coins":7}', '{"version":99}'])("never reads or writes real progress (%s)", (real) => {
    const s = memory({ [KEY]: real, [`${KEY}.bak`]: "old" });
    const wrapped = testStorage(s);
    const save = loadSave(wrapped);
    expect(save).toEqual(DEFAULT_SAVE);
    writeSave(wrapped, { ...save, coins: 500 });
    expect(loadSave(wrapped).coins).toBe(500);
    // An unreadable test save is backed up beside the test key, never over the real backup.
    wrapped.setItem(KEY, "{oops");
    loadSave(wrapped);
    expect([s.data.get(KEY), s.data.get(`${KEY}.bak`)]).toEqual([real, "old"]);
    expect(s.read.filter((k) => k === KEY || k === `${KEY}.bak`)).toEqual([]);
  });
});

describe("own everything", () => {
  it("opens every level and owns every good, in a save that loads back unchanged", () => {
    const before = structuredClone(DEFAULT_SAVE);
    const all = ownEverything(before);
    expect(before).toEqual(DEFAULT_SAVE);
    expect(all.progress.unlocked).toBe(LEVELS.length);
    expect(all.heroes).toEqual(Object.keys(HEROES));
    expect(Object.keys(all.swords).sort()).toEqual(Object.keys(SWORDS).sort());
    expect(all.armors).toEqual(Object.keys(ARMORS));
    expect(all.accessories).toEqual(Object.keys(ACCESSORIES));
    expect(Object.keys(all.items)).toEqual(Object.keys(ITEMS));
    expect([all.armor, all.skills.paladin, all.swords.frost, all.potions]).toEqual([3, 3, 3, BALANCE.potion.maxCarry]);
    const s = memory({});
    writeSave(s, all);
    expect(loadSave(s)).toEqual(all);
  });
});

describe("god mode", () => {
  it("stops hits and status damage", () => {
    const grid = gridOf(PILLARS);
    const env = { ambient: "cold" as const, relief: [], storm: false, zones: [] };
    const fight = (god: boolean): number => {
      const battle = new Battle(grid, resolveHero(DEFAULT_SAVE, BALANCE), BALANCE, 0, 1, env);
      battle.god = god;
      battle.spawn("grunt", grid.start);
      battle.status.apply("poison");
      for (let i = 0; i < 1200; i++) battle.step(50, IDLE);
      return battle.hero.hp;
    };
    expect(fight(false)).toBeLessThan(resolveHero(DEFAULT_SAVE, BALANCE).maxHp);
    expect(fight(true)).toBe(resolveHero(DEFAULT_SAVE, BALANCE).maxHp);
  });
});

describe("clearing the arena", () => {
  it("kills everyone, skips the waves still to come and opens the gates", () => {
    const map = parseLevel(LEVELS[0]!);
    const stats = resolveHero(DEFAULT_SAVE, BALANCE);
    const battle = new Battle({ ...map, solid: (x, y) => map.solid(x, y) }, stats, BALANCE, 0);
    const run = new LevelRun(map, battle, [], 0);
    const { inner } = map.arenas[0]!;
    Object.assign(battle.hero, { x: (inner.x + inner.w / 2) * TILE_SIZE, y: (inner.y + inner.h / 2) * TILE_SIZE });
    run.step(16, IDLE);
    expect(run.locked).toBe(0);
    const alive = battle.enemies.length;
    run.clearArena();
    const events = run.step(16, IDLE).map((e) => e.type);
    expect(events.filter((t) => t === "kill")).toHaveLength(alive);
    expect(events).toContain("unlock");
    expect(events).not.toContain("wave");
    expect([run.locked, battle.enemies.length]).toEqual([null, 0]);
  });
});

describe("frame stats", () => {
  it("reports the current rate and the worst frame of the last window", () => {
    const stats = new FrameStats();
    stats.add(100);
    for (let i = 0; i < 40; i++) stats.add(20);
    expect(stats.read()).toEqual({ fps: 50, ms: 20, worst: 100 });
    // The slow frame ages out of the window.
    for (let t = 0; t < TEST_MODE.worstWindowMs; t += 20) stats.add(20);
    expect(stats.read().worst).toBe(20);
  });
});
