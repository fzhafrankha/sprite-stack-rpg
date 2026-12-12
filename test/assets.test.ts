import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pngSize } from "./helpers/png";
import { IMAGES, MODELS } from "../src/stack/models";

declare module "node:fs" {
  export function readdirSync(path: string, options: { recursive: true }): string[];
}

/** Every file the registries make the boot scene load, with the size it expects. */
const EXPECTED = new Map<string, { w: number; h: number }>([
  ...Object.values(MODELS).map((m) => [`${m.key}.png`, { w: m.frameW * m.slices, h: m.frameH }] as const),
  ...Object.values(IMAGES).map((i) => [`${i.key}.png`, { w: i.w, h: i.h }] as const),
]);

const published = readdirSync("public", { recursive: true });
const art = readdirSync("public/art", { recursive: true });

describe("public/art", () => {
  it.each([...EXPECTED])("has %s at the registered size", (file, size) => {
    expect(art).toContain(file);
    expect(pngSize(`public/art/${file}`)).toEqual(size);
  });

  it("holds no picture that nothing registers", () => {
    expect(art.filter((file) => file.endsWith(".png") && !EXPECTED.has(file))).toEqual([]);
  });

  it("publishes no export sidecar or hidden project folder", () => {
    expect(published.filter((file) => /\.json$|(^|\/)\./.test(file))).toEqual([]);
  });
});
