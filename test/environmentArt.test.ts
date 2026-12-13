import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pngSize } from "./helpers/png";
import { BIOME_ART, ENVIRONMENT_IMAGES, ENVIRONMENT_MODELS, MAP_PAGES } from "../src/art/environment";
import { BIOMES } from "../src/data/levels";
import { ZONE_FRAMES } from "../src/render/zones";

declare module "node:fs" {
  export function existsSync(path: string): boolean;
  export function readdirSync(path: string): string[];
}

const ART = "public/art";

interface Png {
  w: number;
  h: number;
  /** Palette index per pixel, row by row. */
  index: Uint8Array;
  /** RGBA per palette entry. */
  palette: number[][];
}

/** Reads an 8-bit indexed PNG, the only kind the art export writes. */
async function readPng(path: string): Promise<Png> {
  const bytes = readFileSync(path);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const module = "node:zlib";
  const zlib = (await import(/* @vite-ignore */ module)) as { inflateSync(data: Uint8Array): Uint8Array };
  let w = 0;
  let h = 0;
  const palette: number[][] = [];
  const data: Uint8Array[] = [];
  let at = 8;
  while (at < bytes.length) {
    const size = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const body = bytes.subarray(at + 8, at + 8 + size);
    if (type === "IHDR") {
      w = view.getUint32(at + 8);
      h = view.getUint32(at + 12);
      if (body[8] !== 8 || body[9] !== 3) throw new Error(`${path} is not an 8-bit indexed PNG`);
    } else if (type === "PLTE") {
      for (let i = 0; i < size; i += 3) palette.push([body[i]!, body[i + 1]!, body[i + 2]!, 255]);
    } else if (type === "tRNS") {
      body.forEach((alpha, i) => {
        if (palette[i]) palette[i]![3] = alpha;
      });
    } else if (type === "IDAT") data.push(body);
    at += 12 + size;
  }
  const raw = zlib.inflateSync(Uint8Array.from(data.flatMap((d) => [...d])));
  const index = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (w + 1)]!;
    for (let x = 0; x < w; x++) {
      const cur = raw[y * (w + 1) + 1 + x]!;
      const left = x ? index[y * w + x - 1]! : 0;
      const up = y ? index[(y - 1) * w + x]! : 0;
      const upLeft = x && y ? index[(y - 1) * w + x - 1]! : 0;
      let value = cur;
      if (filter === 1) value = cur + left;
      else if (filter === 2) value = cur + up;
      else if (filter === 3) value = cur + ((left + up) >> 1);
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        value = cur + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft);
      }
      index[y * w + x] = value & 255;
    }
  }
  return { w, h, index, palette };
}

const rgb = (png: Png, x: number, y: number): number[] => png.palette[png.index[y * png.w + x]!] ?? [0, 0, 0, 0];
const opaque = (png: Png, x: number, y: number): boolean => rgb(png, x, y)[3]! > 0;
const lin = (c: number): number => ((c / 255) ** 2.2);
/** Relative luminance, 0..1. */
const lum = ([r, g, b]: number[]): number => 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
/** Perceptual brightness without gamma, 0..1. */
const luma = ([r, g, b]: number[]): number => (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255;
const saturation = ([r, g, b]: number[]): number => {
  const hi = Math.max(r!, g!, b!);
  return hi === 0 ? 0 : (hi - Math.min(r!, g!, b!)) / hi;
};

/** Mean of `f` over the opaque pixels of a rect. */
function mean(png: Png, x0: number, y0: number, w: number, h: number, f: (c: number[]) => number): number {
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      if (!opaque(png, x, y)) continue;
      sum += f(rgb(png, x, y));
      n++;
    }
  }
  return n ? sum / n : 0;
}

/** Share of a rect's pixels that are opaque. */
function coverage(png: Png, x0: number, y0: number, w: number, h: number): number {
  let n = 0;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (opaque(png, x, y)) n++;
  return n / (w * h);
}

const hex = ([r, g, b]: number[]): number => (r! << 16) | (g! << 8) | b!;
const frame = (png: Png, i: number, size = 16): { x: number; y: number } => ({
  x: (i % (png.w / size)) * size,
  y: Math.floor(i / (png.w / size)) * size,
});

describe("environment art files", () => {
  it("has every model strip at frameW*slices x frameH", () => {
    for (const m of Object.values(ENVIRONMENT_MODELS)) {
      expect(pngSize(`${ART}/${m.key}.png`), m.key).toEqual({ w: m.frameW * m.slices, h: m.frameH });
    }
  });

  it("has every image at its registered size", () => {
    for (const img of Object.values(ENVIRONMENT_IMAGES)) {
      expect(pngSize(`${ART}/${img.key}.png`), img.key).toEqual({ w: img.w, h: img.h });
    }
  });

  it("replaced floor.png with the ground atlas", () => {
    expect(existsSync(`${ART}/floor.png`)).toBe(false);
  });

  it("registers every key a biome names", () => {
    for (const art of Object.values(BIOME_ART)) {
      expect(ENVIRONMENT_IMAGES, art.ground).toHaveProperty(art.ground);
      expect(ENVIRONMENT_IMAGES, art.cliff).toHaveProperty(art.cliff);
      for (const t of [...art.trees, art.boulder, art.gate]) expect(ENVIRONMENT_MODELS, t).toHaveProperty(t);
      for (const p of art.parallax) expect(ENVIRONMENT_IMAGES, p.key).toHaveProperty(p.key);
    }
  });

  it("scrolls the parallax layers back to front, slow to fast", () => {
    for (const art of Object.values(BIOME_ART)) {
      const factors = art.parallax.map((p) => p.factor);
      expect(factors).toEqual([...factors].sort((a, b) => a - b));
    }
  });
});

describe("map nodes", () => {
  it.each(BIOMES.map((b) => [b.id, b] as const))("%s has a registered page with a node per level, inside it with a 24 px margin", (id, b) => {
    const page = MAP_PAGES[id];
    expect(page.nodes).toHaveLength(b.levels.length);
    const { w, h } = ENVIRONMENT_IMAGES[page.image as keyof typeof ENVIRONMENT_IMAGES];
    for (const n of page.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(24);
      expect(n.x).toBeLessThanOrEqual(w - 24);
      expect(n.y).toBeGreaterThanOrEqual(24);
      expect(n.y).toBeLessThanOrEqual(h - 24);
    }
  });

  it.each(BIOMES.map((b) => [b.id, MAP_PAGES[b.id].nodes] as const))("%s keeps every pair of nodes at least 40 px apart", (_id, nodes) => {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const d = Math.hypot(nodes[i]!.x - nodes[j]!.x, nodes[i]!.y - nodes[j]!.y);
        expect(d, `nodes ${i} and ${j}`).toBeGreaterThanOrEqual(40);
      }
    }
  });
});

const GROUNDS = ["ground", "castleGround", "peaksGround", "desertGround", "cryptGround"] as const;

describe("peaks map page", () => {
  it("keeps every node clear of the map buttons at the top", () => {
    for (const n of [...MAP_PAGES.frozenPeaks.nodes, ...MAP_PAGES.scorchedDesert.nodes, ...MAP_PAGES.sunkenCrypt.nodes]) expect(n.y).toBeGreaterThanOrEqual(78);
  });
});

describe("ground atlas", () => {
  it("draws the dirt road at least 25% brighter than the grass, by luminance and by luma", async () => {
    for (const key of GROUNDS) {
      const png = await readPng(`${ART}/${key}.png`);
      const base = [0, 1, 2, 3].map((i) => frame(png, i));
      const road = frame(png, 8 + 15);
      const contrast = (f: (c: number[]) => number): number => {
        const floor = base.reduce((s, b) => s + mean(png, b.x, b.y, 16, 16, f), 0) / base.length;
        const dirt = mean(png, road.x, road.y, 16, 16, f);
        return (dirt - floor) / dirt;
      };
      expect(contrast(lum), `${key} luminance`).toBeGreaterThanOrEqual(0.25);
      expect(contrast(luma), `${key} luma`).toBeGreaterThanOrEqual(0.25);
    }
  });

  it("opens exactly the edges of the mask (N1 E2 S4 W8) and no others, with the same span in every frame", async () => {
    for (const key of GROUNDS) {
      const png = await readPng(`${ART}/${key}.png`);
      const edge = (mask: number, side: 1 | 2 | 4 | 8): string => {
        const { x, y } = frame(png, 8 + mask);
        let s = "";
        for (let i = 0; i < 16; i++) {
          const px = side === 1 ? [x + i, y] : side === 4 ? [x + i, y + 15] : side === 8 ? [x, y + i] : [x + 15, y + i];
          s += opaque(png, px[0]!, px[1]!) ? "1" : "0";
        }
        return s;
      };
      for (const side of [1, 2, 4, 8] as const) {
        const spans = new Set<string>();
        for (let mask = 0; mask < 16; mask++) {
          if (mask & side) spans.add(edge(mask, side));
          else expect(edge(mask, side), `${key} mask ${mask} side ${side}`).toBe("0".repeat(16));
        }
        expect(spans.size, `${key} side ${side}`).toBe(1);
        expect([...spans][0]).toContain("1");
      }
    }
  });

  it("fills the grass and the deep forest frames", async () => {
    for (const key of GROUNDS) {
      const png = await readPng(`${ART}/${key}.png`);
      for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) {
        const { x, y } = frame(png, i);
        expect(coverage(png, x, y, 16, 16), `${key} frame ${i}`).toBe(1);
      }
    }
  });
});

describe("backdrops", () => {
  const far = ["bgForestFar", "bgCastleFar", "bgPeaksFar", "bgDesertFar", "bgCryptFar"] as const;
  const layers = ["bgForestFar", "bgForestMid", "bgForestNear", "bgCastleFar", "bgCastleMid", "bgPeaksFar", "bgPeaksMid", "bgPeaksNear", "bgDesertFar", "bgDesertMid", "bgDesertNear", "bgCryptFar", "bgCryptMid", "bgCryptNear"] as const;

  it("ends each far layer in a flat band of the biome fog colour", async () => {
    const pairs = [
      ["bgForestFar", BIOME_ART.cursedForest.fog],
      ["bgCastleFar", BIOME_ART.castle.fog],
      ["bgPeaksFar", BIOME_ART.frozenPeaks.fog],
      ["bgDesertFar", BIOME_ART.scorchedDesert.fog],
      ["bgCryptFar", BIOME_ART.sunkenCrypt.fog],
    ] as const;
    for (const [key, fog] of pairs) {
      const png = await readPng(`${ART}/${key}.png`);
      for (let y = png.h - 6; y < png.h; y++) {
        for (let x = 0; x < png.w; x++) expect(hex(rgb(png, x, y)), `${key} ${x},${y}`).toBe(fog);
      }
    }
  });

  it("covers the whole far layer and leaves the top of mid and near layers clear", async () => {
    for (const key of far) {
      const png = await readPng(`${ART}/${key}.png`);
      expect(coverage(png, 0, 0, png.w, png.h), key).toBe(1);
    }
    for (const key of ["bgForestMid", "bgForestNear", "bgCastleMid", "bgPeaksMid", "bgPeaksNear", "bgDesertMid", "bgDesertNear", "bgCryptMid", "bgCryptNear"] as const) {
      const png = await readPng(`${ART}/${key}.png`);
      for (let x = 0; x < png.w; x++) expect(opaque(png, x, 0), `${key} column ${x}`).toBe(false);
    }
  });

  it("repeats sideways without a visible seam", async () => {
    for (const key of layers) {
      const png = await readPng(`${ART}/${key}.png`);
      let seam = 0;
      let inner = 0;
      let columns = 0;
      for (let y = 0; y < png.h; y++) {
        const a = rgb(png, png.w - 1, y);
        const b = rgb(png, 0, y);
        seam += Math.abs((opaque(png, png.w - 1, y) ? luma(a) : -1) - (opaque(png, 0, y) ? luma(b) : -1));
        for (let x = 0; x < png.w - 1; x += 8) {
          const c = rgb(png, x, y);
          const d = rgb(png, x + 1, y);
          inner += Math.abs((c[3] ? luma(c) : -1) - (d[3] ? luma(d) : -1));
          columns++;
        }
      }
      expect(seam / png.h, key).toBeLessThanOrEqual((inner / columns) * 1.5 + 0.01);
    }
  });

  it("makes the near forest darker and more saturated than the far one", async () => {
    const farPng = await readPng(`${ART}/bgForestFar.png`);
    const nearPng = await readPng(`${ART}/bgForestNear.png`);
    expect(mean(nearPng, 0, 0, nearPng.w, nearPng.h, luma)).toBeLessThan(mean(farPng, 0, 0, farPng.w, farPng.h, luma));
    expect(mean(nearPng, 0, 0, nearPng.w, nearPng.h, saturation)).toBeGreaterThan(
      mean(farPng, 0, 0, farPng.w, farPng.h, saturation),
    );
  });
});

describe("props", () => {
  it("fills every slice of every model drawn for the environment", async () => {
    for (const m of Object.values(ENVIRONMENT_MODELS)) {
      if (m.key === "wall") continue;
      const png = await readPng(`${ART}/${m.key}.png`);
      for (let s = 0; s < m.slices; s++) {
        const solid = coverage(png, s * m.frameW, 0, m.frameW, m.frameH);
        expect(solid, `${m.key} slice ${s}`).toBeGreaterThan(0);
      }
    }
  });

  it("makes cliff faces that join side by side", async () => {
    const { frameW, frameH } = ENVIRONMENT_IMAGES.cliff;
    for (const key of ["cliff", "iceCliff", "sandCliff", "cryptCliff"]) {
    const png = await readPng(`${ART}/${key}.png`);
    const column = (f: number, x: number): string =>
      Array.from({ length: frameH }, (_, y) => (opaque(png, f * frameW + x, y) ? "1" : "0")).join("");
    for (let f = 0; f < 3; f++) {
      expect(column(f, 0), `frame ${f}`).toBe(column(0, 0));
      expect(column(f, frameW - 1), `frame ${f}`).toBe(column(0, 0));
    }
    }
  });

  it("cuts holes in the canopy so the hero shows through", async () => {
    const png = await readPng(`${ART}/canopy.png`);
    for (let f = 0; f < 3; f++) {
      const solid = coverage(png, f * 64, 0, 64, 48);
      expect(solid, `frame ${f}`).toBeGreaterThan(0.35);
      expect(solid, `frame ${f}`).toBeLessThan(0.9);
    }
  });

  it("draws something in every decal frame", async () => {
    const png = await readPng(`${ART}/decals.png`);
    for (let f = 0; f < 14; f++) expect(coverage(png, f * 16, 0, 16, 16), `decal ${f}`).toBeGreaterThan(0);
  });
});

describe("frozen peaks art", () => {
  it.each([
    ["peaksGround", "ground"],
    ["iceCliff", "cliff"],
    ["treeSnow", "treePine"],
    ["treeBare", "treePine"],
    ["iceBoulder", "boulder"],
    ["cairn", "shrine"],
    ["campfire", "torch"],
    ["brazier", "torch"],
    ["bgPeaksFar", "bgForestFar"],
    ["bgPeaksMid", "bgForestMid"],
    ["bgPeaksNear", "bgForestNear"],
    ["mapPeaks", "mapForest"],
    ["mapCastle", "mapForest"],
    ["desertGround", "peaksGround"],
    ["sandCliff", "iceCliff"],
    ["cactus", "treeSnow"],
    ["palm", "treeBare"],
    ["sandRock", "iceBoulder"],
    ["obelisk", "cairn"],
    ["well", "campfire"],
    ["awning", "brazier"],
    ["bgDesertFar", "bgPeaksFar"],
    ["bgDesertMid", "bgPeaksMid"],
    ["bgDesertNear", "bgPeaksNear"],
    ["mapDesert", "mapPeaks"],
  ])("%s is its own picture, not a copy of %s", (key, source) => {
    expect(String(readFileSync(`${ART}/${key}.png`))).not.toBe(String(readFileSync(`${ART}/${source}.png`)));
  });

  it("draws something in every zone and weather frame, each zone with a pattern of its own", async () => {
    const zones = await readPng(`${ART}/zones.png`);
    const patterns = new Set<string>();
    for (let f = 0; f < 9; f++) {
      expect(coverage(zones, f * 16, 0, 16, 16), `zone ${f}`).toBeGreaterThan(0.1);
      // Shape only, by brightness against the frame's mean, so two zones cannot differ by colour alone.
      const mid = mean(zones, f * 16, 0, 16, 16, luma);
      let shape = "";
      for (let y = 0; y < 16; y++) for (let x = f * 16; x < f * 16 + 16; x++) shape += opaque(zones, x, y) && luma(rgb(zones, x, y)) > mid ? "1" : "0";
      patterns.add(shape);
    }
    expect(patterns.size).toBe(9);
    const used = Object.values(ZONE_FRAMES);
    expect(new Set(used).size, "one frame per zone kind").toBe(used.length);
    expect(Math.max(...used)).toBeLessThan(zones.w / 16);
    const weather = await readPng(`${ART}/weather.png`);
    for (let f = 0; f < 6; f++) expect(coverage(weather, f * 8, 0, 8, 8), `weather ${f}`).toBeGreaterThan(0);
  });
});

describe("sunken crypt art", () => {
  const own = ["cryptGround", "cryptCliff", "deadTree", "cryptColumn", "tombstone", "sarcophagus", "angelStatue", "lantern", "bgCryptFar", "bgCryptMid", "bgCryptNear", "mapCrypt", "darkness", "hands", "puddle", "mist", "wisp"];

  // The stand-ins were desert copies, so "its own picture" means unlike every other file of its size.
  it.each(own)("%s is its own picture", (key) => {
    const mine = String(readFileSync(`${ART}/${key}.png`));
    const size = JSON.stringify(pngSize(`${ART}/${key}.png`));
    for (const file of readdirSync(ART)) {
      if (file === `${key}.png` || JSON.stringify(pngSize(`${ART}/${file}`)) !== size) continue;
      expect(String(readFileSync(`${ART}/${file}`)), file).not.toBe(mine);
    }
  });

  it("clears the darkness within 40 px of the centre and makes it solid, near black, from 64 px out", async () => {
    const png = await readPng(`${ART}/darkness.png`);
    let wrong = 0;
    for (let y = 0; y < png.h; y++) {
      for (let x = 0; x < png.w; x++) {
        const d = Math.hypot(x + 0.5 - png.w / 2, y + 0.5 - png.h / 2);
        const c = rgb(png, x, y);
        if (d <= 40 && c[3]! > 0) wrong++;
        else if (d >= 64 && (c[3]! < 255 || luma(c) > 0.1)) wrong++;
      }
    }
    expect(wrong).toBe(0);
  });

  // A checker dither turns into coarse blocks once the picture is scaled up at a low meter.
  it("fades the darkness outwards in steps, never going clear again", async () => {
    const png = await readPng(`${ART}/darkness.png`);
    let wrong = 0;
    for (const y of [png.h / 2, png.h / 2 + 1, png.h / 2 + 7]) {
      for (let x = png.w / 2 + 1; x < png.w; x++) if (rgb(png, x, y)[3]! < rgb(png, x - 1, y)[3]!) wrong++;
    }
    expect(wrong).toBe(0);
  });

  it("draws three different hand frames, a puddle, mist and a wisp", async () => {
    const hands = await readPng(`${ART}/hands.png`);
    const shapes = [0, 1, 2].map((f) => Array.from({ length: 256 }, (_, i) => (opaque(hands, f * 16 + (i % 16), Math.floor(i / 16)) ? "1" : "0")).join(""));
    expect(new Set(shapes).size).toBe(3);
    for (const s of shapes) expect(s).toContain("1");
    for (const key of ["puddle", "mist", "wisp"]) {
      const png = await readPng(`${ART}/${key}.png`);
      const solid = coverage(png, 0, 0, png.w, png.h);
      expect(solid, key).toBeGreaterThan(0.2);
      expect(solid, key).toBeLessThan(0.95);
    }
  });
});
