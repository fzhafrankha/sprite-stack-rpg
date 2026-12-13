import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { ACCESSORIES, ARMOR, ARMORS, SKILLS, SWORDS } from "../src/config/shop";
import { NO_GEAR, resolveHero } from "../src/game/loadout";
import { DEFAULT_SAVE } from "../src/save/save";
import type { AccessoryId, HeroStats, SaveData } from "../src/types/shared";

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
    expect(resolveHero(thorn, BALANCE)).toMatchObject({ attackDamage: SWORDS.thorn.damage[2], swordModel: SWORDS.thorn.model, doubleEvery: 3 });
  });

  it("applies armor, and assist mode halves what is left", () => {
    expect(resolveHero(save({ armor: 2 }), BALANCE).damageTakenMul).toBeCloseTo(0.76);
    const assisted = save({ armor: 2, settings: { ...DEFAULT_SAVE.settings, assist: true } });
    expect(resolveHero(assisted, BALANCE).damageTakenMul).toBeCloseTo(0.38);
    expect(ARMOR.damageTakenMul[2]).toBe(0.76);
  });

  it("gives the warden the nova, with its slow, at the skill tier of that hero", () => {
    const warden = save({ hero: "warden", heroes: ["knight", "warden"], skills: { knight: 3, warden: 1, flameDancer: 0, paladin: 0, stormCaller: 0 } });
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

  it("wears a resistance armor instead of the tiered one, and assist still halves it", () => {
    const worn = save({ armor: 3, armors: ["coldArmor"], wornArmor: "coldArmor" });
    expect(resolveHero(worn, BALANCE)).toMatchObject({ damageTakenMul: ARMORS.coldArmor.damageTakenMul, resist: { cold: ARMORS.coldArmor.resistMul, poison: 1, burn: 1 } });
    const assisted = save({ armors: ["coldArmor"], wornArmor: "coldArmor", settings: { ...DEFAULT_SAVE.settings, assist: true } });
    expect(resolveHero(assisted, BALANCE).damageTakenMul).toBeCloseTo(ARMORS.coldArmor.damageTakenMul / 2);
  });

  it("folds the accessory into plain numbers, and resistances multiply", () => {
    const base = resolveHero(DEFAULT_SAVE, BALANCE);
    expect(base).toMatchObject({ ...NO_GEAR, knockbackMul: SWORDS.iron.knockbackMul });
    const wear = (accessory: AccessoryId, extra: Partial<SaveData> = {}): HeroStats => resolveHero(save({ accessories: [accessory], accessory, ...extra }), BALANCE);
    expect(wear("swiftBoots").speed).toBeCloseTo(base.speed * ACCESSORIES.swiftBoots.speedMul!);
    expect(wear("lifeAmulet").maxHp).toBe(base.maxHp + ACCESSORIES.lifeAmulet.maxHpBonus!);
    expect([wear("coinRing").coinMul, wear("iceCleats").slideMul]).toEqual([ACCESSORIES.coinRing.coinMul, 0]);
    const both = wear("warmCharm", { armors: ["coldArmor"], wornArmor: "coldArmor" });
    expect(both.resist.cold).toBeCloseTo(ARMORS.coldArmor.resistMul * ACCESSORIES.warmCharm.resistMul!);
  });

  it("carries the sword's on-hit effect and the new skills' extras at their tier", () => {
    expect(resolveHero(save({ sword: "venom", swords: { venom: 1 } }), BALANCE).onHit).toEqual(SWORDS.venom.onHit);
    const dancer = save({ hero: "flameDancer", heroes: ["knight", "flameDancer"], skills: { ...DEFAULT_SAVE.skills, flameDancer: 2 } });
    expect(resolveHero(dancer, BALANCE)).toMatchObject({ skill: "fireRing", skillBurnMs: SKILLS.fireRing.burnMs[2], skillHeal: 0 });
    const paladin = save({ hero: "paladin", heroes: ["knight", "paladin"], skills: { ...DEFAULT_SAVE.skills, paladin: 3 } });
    expect(resolveHero(paladin, BALANCE)).toMatchObject({ skill: "holyShield", skillHeal: SKILLS.holyShield.heal[3], skillShieldMs: SKILLS.holyShield.shieldMs[3] });
  });
});

it("turns the desert's heat too with the fire armor", () => {
  const save = { ...DEFAULT_SAVE, armors: ["fireArmor" as const], wornArmor: "fireArmor" as const };
  expect(resolveHero(save, BALANCE).resist).toEqual({ cold: 1, poison: 1, burn: 0.25, heat: 0.25 });
});
