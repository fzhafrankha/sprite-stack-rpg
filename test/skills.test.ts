import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { SKILLS } from "../src/config/shop";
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
