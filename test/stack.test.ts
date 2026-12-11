import type Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { bakeStack } from "../src/stack/bake";
import { ANGLE_STEPS, angleToStep, bakedSize } from "../src/stack/math";

it("maps angles to 32 steps and wraps", () => {
  expect(angleToStep(0)).toBe(0);
  expect(angleToStep(Math.PI * 2)).toBe(0);
  expect(angleToStep(-Math.PI / 16)).toBe(31);
  expect(angleToStep(Math.PI)).toBe(16);
});

it("sizes the baked frame for any rotation", () => {
  const s = bakedSize({ key: "k", frameW: 16, frameH: 16, slices: 12 });
  expect([s.w, s.h]).toEqual([23, 34]);
  expect(s.originY).toBeCloseTo(22.5 / 34);
});

describe("bakeStack", () => {
  const model = { key: "k", frameW: 16, frameH: 16, slices: 12 };

  function fakeScene(stripWidth: number): { scene: Phaser.Scene; frames: number[]; draws: number[] } {
    const frames: number[] = [];
    const draws: number[] = [];
    const keys = new Set(["k"]);
    const context = {
      imageSmoothingEnabled: true,
      save: (): void => {},
      restore: (): void => {},
      translate: (): void => {},
      rotate: (): void => {},
      drawImage: (_img: unknown, sx: number): void => void draws.push(sx),
    };
    const textures = {
      exists: (key: string): boolean => keys.has(key),
      get: (): unknown => ({ getSourceImage: () => ({ width: stripWidth, height: 16 }) }),
      createCanvas: (key: string): unknown => {
        keys.add(key);
        return { context, add: (frame: number) => frames.push(frame), refresh: () => {} };
      },
    };
    return { scene: { textures } as unknown as Phaser.Scene, frames, draws };
  }

  it("draws every slice bottom first into 32 frames, once per key", () => {
    const { scene, frames, draws } = fakeScene(16 * 12);
    const key = bakeStack(scene, model);
    expect(bakeStack(scene, model)).toBe(key);
    expect(key).not.toBe(model.key);
    expect(frames).toEqual([...Array(ANGLE_STEPS).keys()]);
    expect(draws).toHaveLength(ANGLE_STEPS * model.slices);
    expect(draws.slice(0, 2)).toEqual([0, 16]);
  });

  it("rejects a strip that does not match the model", () => {
    expect(() => bakeStack(fakeScene(16 * 11).scene, model)).toThrow(/192x16/);
  });
});
