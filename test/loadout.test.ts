import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { ARMOR, SKILLS, SWORDS } from "../src/config/shop";
import { resolveHero } from "../src/game/loadout";
import { DEFAULT_SAVE } from "../src/save/save";
import type { SaveData } from "../src/types/shared";

const save = (patch: Partial<SaveData>): SaveData => ({ ...structuredClone(DEFAULT_SAVE), ...patch });

describe("resolveHero", () => {
  it("is the knight with a base iron sword and no armor by default", () => {
    const hero = resolveHero(DEFAULT_SAVE, BALANCE);
    expect(hero).toMatchObject({
      id: "knight",
      maxHp: BALANCE.heroes.knight.maxHp,
      attackDamage: 20,
      swordModel: "sword",
      skill: "spinSlash",
      skillDamage: 35,
      skillRadius: 48,
      skillCooldownMs: 5000,
      slowMs: 0,
      damageTakenMul: 1,
    });
  });

  it("reads the sword and its tier from the save", () => {
    const thorn = save({ sword: "thorn", swords: { iron: 0, thorn: 2 } });
    expect(resolveHero(thorn, BALANCE)).toMatchObject({ attackDamage: 34, swordModel: SWORDS.thorn.model });
  });

  it("applies armor, and assist mode halves what is left", () => {
    expect(resolveHero(save({ armor: 2 }), BALANCE).damageTakenMul).toBeCloseTo(0.76);
    const assisted = save({ armor: 2, settings: { ...DEFAULT_SAVE.settings, assist: true } });
    expect(resolveHero(assisted, BALANCE).damageTakenMul).toBeCloseTo(0.38);
    expect(ARMOR.damageTakenMul[2]).toBe(0.76);
  });

  it("gives the warden the nova, with its slow, at the skill tier of that hero", () => {
    const warden = save({ hero: "warden", heroes: ["knight", "warden"], skills: { knight: 3, warden: 1 } });
    expect(resolveHero(warden, BALANCE)).toMatchObject({
      id: "warden",
      maxHp: 85,
      speed: 96,
      skill: "frostNova",
      skillDamage: SKILLS.frostNova.damage[1],
      skillRadius: 60,
      slowMul: 0.5,
      slowMs: 2400,
    });
  });
});
