import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { validateBalance } from "../src/config/validate";

describe("validateBalance", () => {
  it("accepts the shipped balance", () => {
    expect(validateBalance(BALANCE)).toEqual(BALANCE);
  });

  it("rejects bad balance data and names the path", () => {
    const bad = structuredClone(BALANCE);
    bad.enemies.grunt.maxHp = -1;
    expect(() => validateBalance(bad)).toThrow(/enemies\.grunt\.maxHp/);
  });

  it("rejects a bad starting potion count", () => {
    const bad = structuredClone(BALANCE);
    bad.potion.start = -1;
    expect(() => validateBalance(bad)).toThrow(/potion\.start/);
    bad.potion.start = bad.potion.maxCarry + 1;
    expect(() => validateBalance(bad)).toThrow(/potion\.start/);
  });

  it("names a missing section", () => {
    expect(() => validateBalance({ ...BALANCE, potion: undefined })).toThrow(/potion/);
  });
});

describe("shop config", () => {
  it("rises with each tier", async () => {
    const { ARMOR, SKILLS, SWORDS, PRICES } = await import("../src/config/shop");
    const rising = (values: readonly number[]): boolean => values.every((v, i) => i === 0 || v > values[i - 1]!);
    for (const sword of Object.values(SWORDS)) expect([rising(sword.damage), rising(sword.upgrade)]).toEqual([true, true]);
    const steady = (values: readonly number[]): boolean => values.every((v, i) => i === 0 || v >= values[i - 1]!);
    // A skill gets stronger by damage or by healing, and nothing it does shrinks.
    for (const skill of Object.values(SKILLS)) {
      expect(rising(skill.damage) || rising(skill.heal)).toBe(true);
      expect([skill.radius, skill.slowMs, skill.burnMs, skill.heal, skill.shieldMs].every(steady)).toBe(true);
    }
    expect(ARMOR.damageTakenMul.every((m, i, all) => i === 0 || m < all[i - 1]!)).toBe(true);
    expect(rising(ARMOR.price) && rising(PRICES.skillUpgrade)).toBe(true);
  });
});
