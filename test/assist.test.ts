import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { ECONOMY } from "../src/config/shop";
import { Battle } from "../src/game/battle";
import { resolveHero } from "../src/game/loadout";
import { DEFAULT_SAVE } from "../src/save/save";
import { gridOf, PILLARS } from "./helpers/grid";

const level = gridOf(PILLARS);
const idle = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };

/** Steps a fight with one grunt in reach until it lands a hit, and returns the health lost. */
function firstHurt(battle: Battle): number {
  const grunt = battle.spawn("grunt", battle.hero);
  for (let t = 0; t < 5000; t += 20) {
    Object.assign(grunt, { x: battle.hero.x + 12, y: battle.hero.y });
    for (const e of battle.step(20, idle)) if (e.type === "hurt") return e.amount;
  }
  throw new Error("never hurt");
}

describe("assist mode turned on during a level", () => {
  const plain = resolveHero(DEFAULT_SAVE, BALANCE);
  const assisted = resolveHero({ ...DEFAULT_SAVE, settings: { ...DEFAULT_SAVE.settings, assist: true } }, BALANCE);

  it("lowers the damage of the running battle, and turns off again", () => {
    const battle = new Battle(level, plain, BALANCE, 0);
    const full = firstHurt(battle);
    battle.damageTakenMul = assisted.damageTakenMul;
    expect(firstHurt(battle)).toBe(Math.round(full * ECONOMY.assistDamageMul));
    battle.damageTakenMul = plain.damageTakenMul;
    expect(firstHurt(battle)).toBe(full);
  });
});
