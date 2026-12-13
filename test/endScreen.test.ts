import { NO_GEAR } from "../src/game/loadout";
import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { Battle, type Intent } from "../src/game/battle";
import { screenFor } from "../src/game/pause";
import type { HeroStats } from "../src/types/shared";
import { gridOf, PILLARS } from "./helpers/grid";

// Inline, so this rule test does not move when the hero is retuned.
const HERO: HeroStats = {
  id: "knight",
  maxHp: 100,
  speed: 80,
  attackRange: 30,
  attackCooldownMs: 300,
  dashSpeed: 200,
  dashMs: 150,
  dashCooldownMs: 800,
  skill: "spinSlash",
  model: "knight",
  attackDamage: 15,
  swordModel: "sword",
  skillDamage: 30,
  skillRadius: 40,
  skillCooldownMs: 5000,
  slowMs: 0,
  slowMul: 1,
  damageTakenMul: 1,
  ...NO_GEAR,
};
const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };

describe("Battle.sinceEnd", () => {
  it("counts play time from the final blow", () => {
    const battle = new Battle(gridOf(PILLARS), HERO, BALANCE, 1);
    battle.step(16, idle);
    expect(battle.sinceEnd()).toBeLessThan(0);
    battle.hero.hp = 0;
    battle.step(16, idle);
    expect(battle.sinceEnd()).toBe(0);
    battle.step(20, { ...idle, attack: true, skill: true, potion: true });
    expect(battle.sinceEnd()).toBe(20);
    expect([battle.phase, battle.hero.hp, battle.hero.potions]).toEqual(["dead", 0, 1]);
  });
});

describe("screenFor", () => {
  const base = { portrait: false, menu: false, phase: "playing", sinceEndMs: -Infinity, delayMs: 600 } as const;

  it("holds the end screen back until the delay has passed", () => {
    for (const [phase, screen] of [["won", "win"], ["dead", "dead"]] as const) {
      expect(screenFor({ ...base, phase, sinceEndMs: 0 })).toBe("none");
      expect(screenFor({ ...base, phase, sinceEndMs: 599 })).toBe("none");
      expect(screenFor({ ...base, phase, sinceEndMs: 600 })).toBe(screen);
    }
  });

  it("shows the rotate and pause screens at once", () => {
    expect(screenFor(base)).toBe("none");
    expect(screenFor({ ...base, menu: true })).toBe("pause");
    expect(screenFor({ ...base, phase: "won", sinceEndMs: 0, portrait: true })).toBe("rotate");
  });
});
