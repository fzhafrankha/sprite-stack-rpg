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
