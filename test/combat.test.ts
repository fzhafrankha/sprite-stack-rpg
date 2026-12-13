import { describe, expect, it } from "vitest";
import { Cooldown, applyDamage, clampDelta, nearestTarget, usePotion } from "../src/game/combat";
import { stepEnemy } from "../src/game/enemyAi";
import { isPaused, nextMenu } from "../src/game/pause";
import type { EnemyDef } from "../src/types/shared";

const def: EnemyDef = {
  ...{ maxHp: 40, speed: 45, damage: 10, attackRange: 18, windupMs: 500, cooldownMs: 1200, coins: 5 },
  ...{ behavior: "melee", model: "goblin", bodyPx: 10, knockbackMul: 1 },
  ...{ keepAwayPx: 0, projectileSpeed: 0, aoeRadius: 0, lungeSpeed: 0, puddleMs: 0 },
};

describe("combat", () => {
  it("picks the nearest living target in range", () => {
    const t = [{ x: 5, y: 0, hp: 0 }, { x: 20, y: 0, hp: 10 }, { x: 10, y: 0, hp: 10 }];
    expect(nearestTarget({ x: 0, y: 0 }, t, 28)).toBe(t[2]);
    expect(nearestTarget({ x: 0, y: 0 }, t, 8)).toBeNull();
  });
  it("does not waste a potion at full HP or with none", () => {
    expect(usePotion(100, 100, 2, 40)).toEqual({ hp: 100, count: 2 });
    expect(usePotion(50, 100, 0, 40)).toEqual({ hp: 50, count: 0 });
    expect(usePotion(80, 100, 1, 40)).toEqual({ hp: 100, count: 0 });
  });
  it("never drops HP below zero", () => {
    expect(applyDamage(10, 4)).toBe(6);
    expect(applyDamage(10, 25)).toBe(0);
  });
  it("blocks reuse until the cooldown ends", () => {
    const c = new Cooldown(500);
    expect(c.tryUse(0)).toBe(true);
    expect(c.tryUse(499)).toBe(false);
    expect(c.remaining(100)).toBe(400);
    expect(c.tryUse(500)).toBe(true);
    expect(c.remaining(2000)).toBe(0);
  });
  it("clamps long frames", () => {
    expect(clampDelta(60_000)).toBeCloseTo(1000 / 30);
  });
});

describe("enemy AI", () => {
  it("telegraphs before striking, strikes once", () => {
    let r = stepEnemy({ phase: "chase", timerMs: 0 }, 10, def, 16);
    expect([r.state.phase, r.strike]).toEqual(["windup", false]);
    r = stepEnemy(r.state, 10, def, def.windupMs);
    expect([r.state.phase, r.strike]).toEqual(["recover", true]);
    r = stepEnemy(r.state, 10, def, 16);
    expect(r.strike).toBe(false);
  });
  it("moves only while chasing out of range, and chases again after cooldown", () => {
    expect(stepEnemy({ phase: "chase", timerMs: 0 }, 100, def, 16).move).toBe(true);
    const r = stepEnemy({ phase: "recover", timerMs: def.cooldownMs }, 100, def, def.cooldownMs);
    expect([r.state.phase, r.move]).toEqual(["chase", false]);
  });
});

describe("pause", () => {
  it.each([[true, false, false], [false, true, false], [false, false, true]])(
    "pauses for user=%s hidden=%s portrait=%s",
    (user, hidden, portrait) => expect(isPaused({ user, hidden, portrait })).toBe(true),
  );
  it("runs when no reason to pause", () => {
    expect(isPaused({ user: false, hidden: false, portrait: false })).toBe(false);
  });
});

describe("pause menu", () => {
  const calm = { pressed: false, hidden: false, portrait: false, phase: "playing" } as const;

  it("toggles on a press", () => {
    expect(nextMenu(false, { ...calm, pressed: true })).toBe(true);
    expect(nextMenu(true, { ...calm, pressed: true })).toBe(false);
  });

  it.each(["hidden", "portrait"] as const)("opens when %s mid-fight and stays open afterwards", (reason) => {
    const open = nextMenu(false, { ...calm, [reason]: true });
    expect([open, nextMenu(open, calm)]).toEqual([true, true]);
  });

  it.each(["hidden", "portrait"] as const)("ignores a press while %s", (reason) => {
    expect(nextMenu(true, { ...calm, pressed: true, [reason]: true })).toBe(true);
  });

  it.each(["won", "dead"] as const)("leaves the %s screen alone", (phase) => {
    expect(nextMenu(false, { pressed: true, hidden: true, portrait: true, phase })).toBe(false);
  });
});
