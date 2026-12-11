import { describe, expect, it } from "vitest";
import { clampDelta } from "../src/game/time";

describe("clampDelta", () => {
  it("caps a long frame gap", () => {
    expect(clampDelta(60_000)).toBeCloseTo(1000 / 30);
  });

  it("keeps a normal frame", () => {
    expect(clampDelta(16)).toBe(16);
  });
});
