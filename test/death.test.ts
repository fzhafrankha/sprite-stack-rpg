import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { FEEL } from "../src/config/feel";
import { Battle, type Intent } from "../src/game/battle";
import { DEATH_MS, deathPose, deathRoom, END_DELAY_MS } from "../src/game/death";
import { parseLevel, TILE_SIZE } from "../src/game/level";
import { clearDistance } from "../src/game/path";
import { screenFor } from "../src/game/pause";

const { knockMs, fallMs } = FEEL.death;

describe("deathPose", () => {
  it("starts as the living stance", () => {
    expect(deathPose(0)).toEqual({ travel: 0, fall: 0, alpha: 1, done: false });
  });

  it("slides out fast, then topples, then fades", () => {
    const early = deathPose(knockMs / 2);
    expect(early.travel).toBeGreaterThan(0.5); // eased out: most of the push comes first
    expect(early.fall).toBeLessThan(0.5);
    expect(deathPose(knockMs).travel).toBe(1);
    expect(deathPose(fallMs)).toMatchObject({ fall: 1, alpha: 1 });
    expect(deathPose((fallMs + DEATH_MS) / 2).alpha).toBeCloseTo(0.5);
  });

  it("is over after about half a second", () => {
    expect(DEATH_MS).toBeGreaterThanOrEqual(400);
    expect(DEATH_MS).toBeLessThanOrEqual(600);
    expect(deathPose(DEATH_MS - 1).done).toBe(false);
    expect(deathPose(DEATH_MS)).toEqual({ travel: 1, fall: 1, alpha: 0, done: true });
  });

  it("keeps the win screen back until the body is gone and the number has been seen", () => {
    expect(END_DELAY_MS).toBeGreaterThanOrEqual(Math.max(DEATH_MS, FEEL.numberMs));
    const won = { portrait: false, menu: false, phase: "won", delayMs: END_DELAY_MS } as const;
    expect(screenFor({ ...won, sinceEndMs: DEATH_MS - 1 })).toBe("none");
  });
});

describe("deathRoom", () => {
  const { knockPx, reachPx } = FEEL.death;

  it("pushes and tips fully with open floor", () => {
    expect(deathRoom(knockPx + reachPx)).toEqual({ pushPx: knockPx, tip: 1 });
  });

  it("gives up the tip before the push, so the head stays out of the wall", () => {
    expect(deathRoom(knockPx + reachPx / 2)).toEqual({ pushPx: knockPx, tip: 0.5 });
    expect(deathRoom(0)).toEqual({ pushPx: 0, tip: 0 });
  });
});

describe("clearDistance", () => {
  // A one-tile wall with open floor behind it.
  const level = parseLevel({
    id: "t",
    tiles: ["#######", "#P.#.E#", "#######"],
    waves: [[{ enemy: "grunt", count: 1 }]],
  });
  const at = (tx: number): { x: number; y: number } => ({ x: (tx + 0.5) * TILE_SIZE, y: 1.5 * TILE_SIZE });
  const east = { x: 1, y: 0 };

  it("allows the whole push on open floor", () => {
    expect(clearDistance(level, at(1), east, 10, 5)).toBe(10);
  });

  it("stops the box at a wall and never crosses to the floor behind it", () => {
    // From x 24 the box edge reaches the wall at x 48 after 19 px.
    expect(clearDistance(level, at(1), east, 60, 5)).toBe(19);
  });

  it("does not move a body that already touches the wall", () => {
    expect(clearDistance(level, { x: 3 * TILE_SIZE - 5, y: 24 }, east, 14, 5)).toBe(0);
  });
});

describe("a killing blow", () => {
  it("removes the enemy and brings the next wave in the same step", () => {
    const wave = [{ enemy: "grunt", count: 1 } as const];
    const level = parseLevel({ id: "t", tiles: ["#####", "#P.E#", "#####"], waves: [wave, wave] });
    const battle = new Battle(level, [wave, wave], BALANCE, 1);
    const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
    battle.step(16, idle);
    const first = battle.enemies[0]!;
    Object.assign(first, { hp: 1, x: battle.hero.x + 10 });
    const events = battle.step(16, { ...idle, attack: true });
    expect(events.map((e) => e.type)).toEqual(["swing", "hit", "kill", "spawn"]);
    expect(battle.enemies).not.toContain(first);
  });
});
