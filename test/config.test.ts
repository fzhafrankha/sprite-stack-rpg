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

  it("names a missing section", () => {
    expect(() => validateBalance({ ...BALANCE, potion: undefined })).toThrow(/potion/);
  });
});
