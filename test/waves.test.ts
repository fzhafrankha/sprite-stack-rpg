import { describe, expect, it } from "vitest";
import { WaveRunner } from "../src/game/waves";

describe("WaveRunner", () => {
  it("runs waves only after the previous one dies", () => {
    const w = new WaveRunner([[{ enemy: "grunt", count: 2 }], [{ enemy: "runner", count: 1 }]]);
    expect(w.next(0)).toEqual(["grunt", "grunt"]);
    expect(w.next(1)).toBeNull();
    expect(w.next(0)).toEqual(["runner"]);
    expect(w.cleared).toBe(false);
    expect(w.next(0)).toBeNull();
    expect(w.cleared).toBe(true);
  });
});
