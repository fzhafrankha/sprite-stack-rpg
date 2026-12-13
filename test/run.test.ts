import { NO_GEAR } from "../src/game/loadout";
import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { HIT } from "../src/config/hit";
import { ECONOMY } from "../src/config/shop";
import { Battle, type Intent } from "../src/game/battle";
import { parseLevel, TILE_SIZE } from "../src/game/levelMap";
import { LevelRun, type RunEvent } from "../src/game/run";
import type { LevelDef } from "../src/types/level";
import type { HeroStats } from "../src/types/shared";

const IDLE: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const HERO: HeroStats = {
  id: "knight",
  maxHp: 1000,
  speed: 80,
  attackRange: 30,
  attackCooldownMs: 300,
  dashSpeed: 200,
  dashMs: 150,
  dashCooldownMs: 800,
  skill: "spinSlash",
  model: "knight",
  attackDamage: 5,
  swordModel: "sword",
  skillDamage: 30,
  skillRadius: 40,
  skillCooldownMs: 5000,
  slowMs: 0,
  slowMul: 1,
  damageTakenMul: 1,
  ...NO_GEAR,
};

// 16x12: route P -> gate -> arena -> gate -> G along row 5, a trail to a chest below the start.
const TILES = [
  "################",
  "#o..............",
  "#....##########.",
  "#....#..E.....#.",
  "#....#........#.",
  "#P===D========DG",
  "#.-..#........#.",
  "#.C..#.....E..#.",
  "#....#........#.",
  "#....##########.",
  "#%..............",
  "~~~~~~~~~~~~~~~~",
];
const def = (tiles: string[] = TILES): LevelDef => ({
  id: "forest-01",
  name: "Test",
  biome: "cursedForest",
  tiles,
  arenas: [
    {
      x: 5,
      y: 2,
      w: 10,
      h: 8,
      waves: [[{ enemy: "grunt", count: 2 }], [{ enemy: "grunt", count: 1 }]],
    },
  ],
  props: [],
  canopy: [],
  decorSeed: 1,
});
const at = (tx: number, ty: number): { x: number; y: number } => ({ x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE });

function setup(opened: number[] = [], tiles?: string[]): { run: LevelRun; battle: Battle; map: ReturnType<typeof parseLevel> } {
  const map = parseLevel(def(tiles));
  const battle = new Battle(map, HERO, BALANCE, 1);
  return { run: new LevelRun(map, battle, opened, ECONOMY.chestCoins), battle, map };
}
const place = (battle: Battle, tx: number, ty: number): void => {
  Object.assign(battle.hero, at(tx, ty), { from: at(tx, ty) });
};
const types = (events: RunEvent[]): string[] => events.map((e) => e.type);
/** Kills everything alive, as the hero's blade would. */
const slay = (battle: Battle): void => {
  battle.enemies = [];
};

describe("LevelRun arenas", () => {
  it("does not lock while the hero stands on a gate tile, and locks once the body is fully inside", () => {
    const { run, battle, map } = setup();
    place(battle, 5, 5);
    expect(types(run.step(16, IDLE))).not.toContain("lock");
    expect([run.locked, map.solid(5, 5)]).toEqual([null, false]);

    place(battle, 7, 5);
    const events = run.step(16, IDLE);
    expect(types(events)).toEqual(expect.arrayContaining(["lock", "wave"]));
    expect(events).toContainEqual({ type: "wave", arena: 0, index: 0 });
    expect([run.locked, map.solid(5, 5), map.solid(14, 5)]).toEqual([0, true, true]);
    expect(battle.enemies).toHaveLength(2);
  });

  it("stays locked while any enemy lives, runs the next wave, and unlocks after the last one", () => {
    const { run, battle, map } = setup();
    place(battle, 7, 5);
    run.step(16, IDLE);
    battle.enemies.pop();
    expect(types(run.step(16, IDLE))).not.toContain("wave");
    expect(run.locked).toBe(0);

    slay(battle);
    expect(run.step(16, IDLE)).toContainEqual({ type: "wave", arena: 0, index: 1 });
    expect(battle.enemies).toHaveLength(1);
    expect(run.locked).toBe(0);

    slay(battle);
    expect(run.step(16, IDLE)).toContainEqual({ type: "unlock", arena: 0 });
    expect([run.locked, map.solid(5, 5), map.solid(14, 5)]).toEqual([null, false, false]);
    place(battle, 8, 5);
    expect(types(run.step(16, IDLE))).not.toContain("lock"); // a cleared arena never locks again
  });

  it("spawns at the E tiles in turn", () => {
    const { run, battle, map } = setup();
    place(battle, 7, 5);
    run.step(16, IDLE);
    const [a, b] = map.arenas[0]!.spawns;
    expect(battle.enemies.map(({ x, y }) => ({ x, y }))).toEqual([a, b]);
  });

  it("spawns from the middle when an arena has no E tile", () => {
    const { run, battle } = setup([], TILES.map((row) => row.replaceAll("E", ".")));
    place(battle, 7, 5);
    run.step(16, IDLE);
    expect(battle.enemies).toHaveLength(2);
    expect(battle.enemies[0]).toMatchObject({ x: 10 * TILE_SIZE, y: 6 * TILE_SIZE });
  });

  it("holds the level during a hit stop", () => {
    const { run, battle } = setup();
    battle.spawn("grunt", { x: battle.hero.x + 10, y: battle.hero.y });
    run.step(16, { ...IDLE, attack: true });
    expect(battle.hitStopped).toBe(true);
    place(battle, 7, 5);
    expect(types(run.step(16, IDLE))).not.toContain("lock");
    run.step(HIT.stopMs, IDLE);
    battle.enemies = [];
    expect(types(run.step(16, IDLE))).toContain("lock");
  });
});

describe("LevelRun objective", () => {
  it("is the nearest gate of the next arena, nothing while locked, then the shrine", () => {
    const { run, battle, map } = setup();
    expect(run.objective()).toEqual(at(5, 5));
    place(battle, 7, 5);
    run.step(16, IDLE);
    expect(run.objective()).toBeNull();
    slay(battle);
    run.step(16, IDLE);
    slay(battle);
    run.step(16, IDLE);
    expect(run.objective()).toEqual(map.goal);
  });

  it("skips optional arenas", () => {
    const map = parseLevel({ ...def(), arenas: [{ ...def().arenas[0]!, optional: true }] });
    const battle = new Battle(map, HERO, BALANCE, 1);
    expect(new LevelRun(map, battle, [], 20).objective()).toEqual(map.goal);
  });
});

describe("LevelRun goal", () => {
  it("fires once, only after every arena is cleared, and wins the battle", () => {
    const { run, battle, map } = setup();
    Object.assign(battle.hero, map.goal);
    expect(types(run.step(16, IDLE))).not.toContain("goal");
    expect(battle.phase).toBe("playing");

    place(battle, 7, 5);
    run.step(16, IDLE);
    slay(battle);
    run.step(16, IDLE);
    slay(battle);
    run.step(16, IDLE);
    Object.assign(battle.hero, map.goal);
    const first = run.step(16, IDLE);
    expect(first.filter((e) => e.type === "goal")).toHaveLength(1);
    expect(battle.phase).toBe("won");
    expect(run.step(16, IDLE).filter((e) => e.type === "goal")).toHaveLength(0);
  });
});

describe("LevelRun chests", () => {
  it("pays a fresh chest once and shows an opened one for free", () => {
    const fresh = setup();
    place(fresh.battle, 2, 7);
    expect(fresh.run.step(16, IDLE)).toContainEqual({ type: "chest", index: 0, coins: ECONOMY.chestCoins, fresh: true });
    expect(types(fresh.run.step(16, IDLE))).not.toContain("chest");
    expect(fresh.run.result).toMatchObject({ coins: ECONOMY.chestCoins, chests: 1, chestsTotal: 1 });

    const again = setup([0]);
    place(again.battle, 2, 7);
    expect(again.run.step(16, IDLE)).toContainEqual({ type: "chest", index: 0, coins: 0, fresh: false });
    expect(again.run.result.coins).toBe(0);
  });

  it("counts kill coins in the result", () => {
    const { run, battle } = setup();
    battle.spawn("grunt", { x: battle.hero.x + 10, y: battle.hero.y }).hp = 1;
    run.step(16, { ...IDLE, attack: true });
    expect(run.result.coins).toBe(BALANCE.enemies.grunt.coins);
  });
});

describe("LevelRun coin ring", () => {
  it("multiplies what a chest pays", () => {
    const map = parseLevel(def());
    const battle = new Battle(map, { ...HERO, coinMul: 1.2 }, BALANCE, 0);
    const run = new LevelRun(map, battle, [], 16);
    const chest = map.chests[0]!;
    Object.assign(battle.hero, { x: chest.x, y: chest.y, from: { x: chest.x, y: chest.y } });
    expect(run.step(16, IDLE)).toContainEqual({ type: "chest", index: 0, coins: 19, fresh: true });
  });
});
