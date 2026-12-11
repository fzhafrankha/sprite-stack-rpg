import { describe, expect, it } from "vitest";
import { CHARACTER_IMAGES, CHARACTER_MODELS } from "../src/art/characters";
import { pngSize } from "./helpers/png";

describe("character art", () => {
  for (const m of Object.values(CHARACTER_MODELS)) {
    it(`${m.key} is a ${m.slices}-slice strip of ${m.frameW}x${m.frameH}`, () => {
      expect(pngSize(`public/art/${m.key}.png`)).toEqual({ w: m.frameW * m.slices, h: m.frameH });
      expect(m.frameW).toBeLessThanOrEqual(24);
      expect(m.frameH).toBeLessThanOrEqual(24);
      expect(m.slices).toBeLessThanOrEqual(32);
    });
  }

  for (const img of Object.values(CHARACTER_IMAGES)) {
    it(`${img.key} is ${img.w}x${img.h}, cut into ${img.frameW}x${img.frameH} frames`, () => {
      expect(pngSize(`public/art/${img.key}.png`)).toEqual({ w: img.w, h: img.h });
      expect(img.w % img.frameW).toBe(0);
      expect(img.h % img.frameH).toBe(0);
    });
  }

  it("icons hold the 13 frames the shop and HUD expect", () => {
    expect((CHARACTER_IMAGES.icons.w / CHARACTER_IMAGES.icons.frameW) * (CHARACTER_IMAGES.icons.h / CHARACTER_IMAGES.icons.frameH)).toBe(13);
  });
});
