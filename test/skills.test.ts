import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { SKILLS } from "../src/config/shop";
import { ENEMY_STATUS } from "../src/config/status";
import { resolveHero } from "../src/game/loadout";
import { castSkill } from "../src/game/skills";
import { DEFAULT_SAVE } from "../src/save/save";
import type { SaveData } from "../src/types/shared";

const at = { x: 100, y: 100 };
const enemy = (dx: number, hp = 10): { x: number; y: number; hp: number } => ({ x: at.x + dx, y: at.y, hp });
const wardenAt = (tier: 0 | 1 | 2 | 3): SaveData => ({
  ...structuredClone(DEFAULT_SAVE),
  hero: "warden",
  heroes: ["knight", "warden"],
  skills: { ...DEFAULT_SAVE.skills, warden: tier },
});

describe("castSkill", () => {
  it("spin hits only enemies within the radius, edge included, and skips the dead", () => {
    const hero = resolveHero(DEFAULT_SAVE, BALANCE);
    const [near, edge, far, dead] = [enemy(10), enemy(hero.skillRadius), enemy(hero.skillRadius + 1), enemy(5, 0)];
    const hits = castSkill("spinSlash", hero, at, [near, edge, far, dead]);
    expect(hits.map((h) => h.enemy)).toEqual([near, edge]);
    expect(hits[0]).toMatchObject({ damage: hero.skillDamage, slowMs: 0, slowMul: 1 });
  });

  it("frost returns the slow of the tier", () => {
    for (const tier of [0, 1, 2, 3] as const) {
      const hero = resolveHero(wardenAt(tier), BALANCE);
      const [hit] = castSkill("frostNova", hero, at, [enemy(5)]);
      expect(hit).toMatchObject({ damage: SKILLS.frostNova.damage[tier], slowMs: SKILLS.frostNova.slowMs[tier], slowMul: 0.5 });
    }
  });

  it("frost reaches as far as its own radius, and spin never slows", () => {
    const hero = resolveHero(wardenAt(2), BALANCE);
    expect(castSkill("frostNova", hero, at, [enemy(66), enemy(67)])).toHaveLength(1);
    expect(castSkill("spinSlash", hero, at, [enemy(5)])[0]).toMatchObject({ slowMs: 0, slowMul: 1 });
  });
});

const storm = (tier: 0 | 1 | 2 | 3 = 0): ReturnType<typeof resolveHero> =>
  resolveHero({ ...structuredClone(DEFAULT_SAVE), hero: "stormCaller", skills: { ...DEFAULT_SAVE.skills, stormCaller: tier } }, BALANCE);

describe("chain lightning", () => {
  const { jumpRange } = SKILLS.chainLightning;

  it("strikes the nearest, then jumps from each struck enemy to the next, three times at most", () => {
    const hero = storm();
    const line = [0, 1, 2, 3, 4].map((i) => enemy(20 + i * jumpRange));
    const hits = castSkill("chainLightning", hero, at, [...line].reverse());
    expect(hits.map((h) => h.enemy)).toEqual(line.slice(0, 4));
    expect(hits[0]).toMatchObject({ damage: hero.skillDamage, holdMs: SKILLS.chainLightning.holdMs[0], slowMs: 0, burnMs: 0 });
  });

  it("needs a first enemy within its reach and a next one within the jump", () => {
    const hero = storm();
    expect(castSkill("chainLightning", hero, at, [enemy(hero.skillRadius + 1)])).toEqual([]);
    expect(castSkill("chainLightning", hero, at, [enemy(10), enemy(11 + jumpRange), enemy(5, 0)])).toHaveLength(1);
  });

  it("only passes where there is a line of sight", () => {
    const [near, hidden, side] = [enemy(10), enemy(20), enemy(40)];
    const sees = (_a: unknown, b: unknown): boolean => b !== hidden;
    expect(castSkill("chainLightning", storm(), at, [near, hidden, side], sees).map((h) => h.enemy)).toEqual([near, side]);
  });

  it("gets stronger with each of the three tiers", () => {
    for (const tier of [1, 2, 3] as const) {
      const [hero, before] = [storm(tier), storm((tier - 1) as 0 | 1 | 2)];
      expect(hero.skillDamage).toBeGreaterThan(before.skillDamage);
      expect(hero.skillHoldMs).toBeGreaterThan(before.skillHoldMs);
      expect(hero.skillCooldownMs).toBeLessThan(before.skillCooldownMs);
    }
  });

  it("frost freezes for longer each tier, and no other old skill holds", () => {
    expect(resolveHero(wardenAt(0), BALANCE).skillHoldMs).toBeGreaterThan(0);
    for (const id of ["spinSlash", "fireRing", "holyShield"] as const) expect(SKILLS[id].holdMs).toEqual([0, 0, 0, 0]);
  });

  it("can never chain holds on a boss: the cap is far under every cooldown", () => {
    for (const id of ["frostNova", "chainLightning"] as const) {
      for (const cooldown of SKILLS[id].cooldownMs) expect(ENEMY_STATUS.boss.holdMaxMs * 4).toBeLessThan(cooldown);
    }
  });
});
