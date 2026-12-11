import type Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { bakeStack } from "../src/stack/bake";
import { ANGLE_STEPS, angleToStep, bakedSize, walkPose } from "../src/stack/math";
import { IMAGES, MODELS } from "../src/stack/models";
import { pngSize } from "./helpers/png";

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

const model = { key: "k", frameW: 16, frameH: 16, slices: 12 };

type Rect = { frame: number; sx: number; sy: number; sw: number; sh: number; dx: number; dy: number };

function fakeScene(stripWidth: number): { scene: Phaser.Scene; frames: number[]; draws: number[]; rects: Rect[] } {
  const frames: number[] = [];
  const draws: number[] = [];
  const rects: Rect[] = [];
  const keys = new Set(["k"]);
  let pending: Omit<Rect, "frame">[] = [];
  const context = {
    imageSmoothingEnabled: true,
    save: (): void => {},
    restore: (): void => {},
    translate: (): void => {},
    rotate: (): void => {},
    drawImage: (_img: unknown, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number): void => {
      draws.push(sx);
      pending.push({ sx, sy, sw, sh, dx, dy });
    },
  };
  const add = (frame: number): void => {
    frames.push(frame);
    rects.push(...pending.map((r) => ({ frame, ...r })));
    pending = [];
  };
  const textures = {
    exists: (key: string): boolean => keys.has(key),
    get: (): unknown => ({ getSourceImage: () => ({ width: stripWidth, height: 16 }) }),
    createCanvas: (key: string): unknown => {
      keys.add(key);
      return { context, add, refresh: () => {} };
    },
  };
  return { scene: { textures } as unknown as Phaser.Scene, frames, draws, rects };
}

describe("bakeStack", () => {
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

describe("walk poses", () => {
  it("cycles step A, stand, step B, stand with distance", () => {
    expect([0, 5.9, 6, 12, 18, 24].map((px) => walkPose(px, 6))).toEqual([1, 1, 0, 2, 0, 1]);
  });

  it("bakes two step poses in extra rows for a model with legs", () => {
    const { scene, frames, rects } = fakeScene(16 * 12);
    bakeStack(scene, { ...model, legs: { slices: 2, fromX: 5, stridePx: 2 } });
    expect(frames).toEqual([...Array(ANGLE_STEPS * 3).keys()]);
    // The first angle of step A, bottom slice: each half shifted along x, then the part behind the legs.
    const first = rects.filter((r) => r.frame === ANGLE_STEPS).slice(0, 3);
    expect(first.map(({ sx, sy, sw, sh, dx, dy }) => [sx, sy, sw, sh, dx, dy])).toEqual([
      [5, 0, 11, 8, -1, -8],
      [5, 8, 11, 8, -5, 0],
      [0, 0, 5, 16, -8, -8],
    ]);
    const stepB = rects.filter((r) => r.frame === ANGLE_STEPS * 2).slice(0, 2);
    expect(stepB.map((r) => r.dx)).toEqual([-5, -1]);
  });

  it("keeps every model within the art limits and every image cut into whole frames", () => {
    for (const m of Object.values(MODELS)) {
      expect(Math.max(m.frameW, m.frameH)).toBeLessThanOrEqual(24);
      expect(m.slices).toBeLessThanOrEqual(32);
    }
    for (const i of Object.values(IMAGES)) {
      expect([i.w % i.frameW, i.h % i.frameH]).toEqual([0, 0]);
    }
  });

  it("reads a strip's size from its file", () => {
    expect(pngSize("public/art/knight.png")).toEqual({ w: 16 * 20, h: 16 });
  });

  it("keeps every model's texture within 2048 px", () => {
    for (const m of Object.values(MODELS)) {
      const { w, h } = bakedSize(m);
      expect(w * ANGLE_STEPS).toBeLessThanOrEqual(2048);
      expect(h * (m.legs ? 3 : 1)).toBeLessThanOrEqual(2048);
    }
  });
});
