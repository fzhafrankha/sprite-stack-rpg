import { describe, expect, it } from "vitest";
import { HANDS } from "../src/config/status";
import { handsAt } from "../src/game/hands";

describe("grasping hands", () => {
  it("warn for at least 600 ms before every grab, in every zone, from the first moment of a level", () => {
    expect(HANDS.warnMs).toBeGreaterThanOrEqual(600);
    for (let zone = 0; zone < 8; zone++) {
      let warned = 0;
      let grabs = 0;
      for (let ms = 0; ms < 3 * HANDS.everyMs; ms += 10) {
        const phase = handsAt(ms, zone);
        if (phase === "grab") {
          expect(warned, `zone ${zone} at ${ms}`).toBeGreaterThanOrEqual(HANDS.warnMs - 10);
          grabs++;
        }
        warned = phase === "warn" ? warned + 10 : phase === "grab" ? warned : 0;
      }
      expect(grabs, `zone ${zone}`).toBeGreaterThan(0);
    }
  });
});
