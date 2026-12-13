import { describe, expect, it } from "vitest";
import { jagged, noiseStep } from "../src/fx/skillFx";

const [a, b] = [{ x: 0, y: 0 }, { x: 60, y: 0 }];

describe("chain lightning picture", () => {
  it("is a jagged line from one target to the next", () => {
    const points = jagged(a, b, 1);
    expect([points[0], points.at(-1)]).toEqual([a, b]);
    expect(points.length).toBeGreaterThan(3);
    expect(points.slice(1, -1).every((p) => p.y !== 0 && Math.abs(p.y) <= 6)).toBe(true);
    expect(jagged(a, b, 1)).toEqual(points);
    expect(jagged(a, b, 2)).not.toEqual(points);
  });

  it("holds one shape with flashes off or reduced motion, and flickers otherwise", () => {
    expect(noiseStep(130, { flash: false, reducedMotion: false })).toBe(0);
    expect(noiseStep(130, { flash: true, reducedMotion: true })).toBe(0);
    expect(noiseStep(130, { flash: true, reducedMotion: false })).toBeGreaterThan(0);
  });
});
