import { describe, expect, it } from "vitest";
import { FEEL } from "../src/config/feel";
import { jagged, noiseStep, SkillFx } from "../src/fx/skillFx";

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

/** A SkillFx on a Graphics that only remembers the height of every spike (triangle) filled. */
function spikes(): { fx: SkillFx; heights: number[] } {
  const heights: number[] = [];
  const g: unknown = new Proxy({}, {
    get: (_t, name) => (...args: number[]) => {
      if (name === "fillTriangle") heights.push(args[1]! - args[5]!);
      return g;
    },
  });
  return { fx: new SkillFx({ add: { graphics: () => g } } as never), heights };
}

describe("ice spikes", () => {
  const still = { flash: true, reducedMotion: true };

  it("rings the nova and stands at every frozen enemy's feet", () => {
    const { fx, heights } = spikes();
    fx.frostNova(a, 60);
    fx.draw([a, b], still);
    expect(heights).toHaveLength(FEEL.spikes.novaCount + 2 * FEEL.spikes.heldOffsets.length);
    expect(heights[0]).toBeCloseTo(FEEL.spikes.novaHeight);
  });

  it("grows the ring unless motion is reduced, and takes it away when its time is up", () => {
    const { fx, heights } = spikes();
    fx.frostNova(a, 60);
    fx.draw([], { flash: true, reducedMotion: false });
    expect(heights[0]).toBe(0);
    fx.update(FEEL.spikes.novaMs);
    heights.length = 0;
    fx.draw([], still);
    expect(heights).toEqual([]);
  });
});
