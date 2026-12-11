import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { FEEL } from "../src/config/feel";
import { Battle, type Intent } from "../src/game/battle";
import { DEATH_MS, END_DELAY_MS, gravePose } from "../src/game/death";
import { parseLevel } from "../src/game/level";
import { clearSpot } from "../src/game/path";
import { screenFor } from "../src/game/pause";

const { fallMs, dropPx, flashMs, halfPx } = FEEL.death;

describe("gravePose", () => {
  it("starts high above with no shadow yet", () => {
    expect(gravePose(0)).toEqual({ height: dropPx, shadow: 0, landed: false, alpha: 1, flash: 0, done: false });
  });

  it("falls faster and faster while the shadow grows, and lands within an easy-to-read time", () => {
    expect(fallMs).toBeGreaterThanOrEqual(250);
    expect(fallMs).toBeLessThanOrEqual(300);
    const half = gravePose(fallMs / 2);
    expect(dropPx - half.height).toBeLessThan(dropPx / 2);
    expect(half.shadow).toBeGreaterThan(0);
    expect(half.shadow).toBeLessThan(1);
    expect(gravePose(fallMs - 1).landed).toBe(false);
    expect(gravePose(fallMs)).toMatchObject({ height: 0, shadow: 1, landed: true, flash: 1 });
  });

  it("flashes briefly at the impact", () => {
    expect(gravePose(fallMs - 1).flash).toBe(0);
    expect(gravePose(fallMs + flashMs / 2).flash).toBeCloseTo(0.5);
    expect(gravePose(fallMs + flashMs).flash).toBe(0);
  });

  it("stays planted, then fades, in about 1.2 s", () => {
    expect(DEATH_MS).toBeGreaterThanOrEqual(1100);
    expect(DEATH_MS).toBeLessThanOrEqual(1300);
    expect(gravePose(fallMs + 400).alpha).toBe(1);
    expect(gravePose(DEATH_MS - FEEL.death.fadeMs / 2).alpha).toBeCloseTo(0.5);
    expect(gravePose(DEATH_MS - 1).done).toBe(false);
    expect(gravePose(DEATH_MS)).toMatchObject({ height: 0, alpha: 0, done: true });
  });

  it("keeps the win screen back until the impact has been seen", () => {
    expect(END_DELAY_MS).toBeGreaterThanOrEqual(Math.max(fallMs + 400, FEEL.numberMs));
    expect(END_DELAY_MS).toBeLessThanOrEqual(DEATH_MS);
    const won = { portrait: false, menu: false, phase: "won", delayMs: END_DELAY_MS } as const;
    expect(screenFor({ ...won, sinceEndMs: fallMs + 200 })).toBe("none");
  });
});

describe("clearSpot", () => {
  // Open floor 3 tiles wide and 2 high: x 16..64, y 16..48.
  const level = parseLevel({
    id: "t",
    tiles: ["#####", "#P.E#", "#...#", "#####"],
    waves: [[{ enemy: "grunt", count: 1 }]],
  });

  it("leaves a spot on open floor alone", () => {
    expect(clearSpot(level, { x: 40, y: 32 }, halfPx)).toEqual({ x: 40, y: 32 });
  });

  it("nudges a stone wider than the body out of the walls it would overlap", () => {
    // A goblin touching the left wall, the right wall, and the top left corner.
    expect(clearSpot(level, { x: 21, y: 32 }, halfPx)).toEqual({ x: 16 + halfPx, y: 32 });
    expect(clearSpot(level, { x: 59, y: 32 }, halfPx)).toEqual({ x: 64 - halfPx, y: 32 });
    expect(clearSpot(level, { x: 21, y: 21 }, halfPx)).toEqual({ x: 16 + halfPx, y: 16 + halfPx });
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
