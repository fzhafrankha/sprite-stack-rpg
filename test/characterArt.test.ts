import { describe, expect, it } from "vitest";
import { CHARACTER_IMAGES, CHARACTER_MODELS, ICON } from "../src/art/characters";
import { readFileSync } from "node:fs";
import { pngSize } from "./helpers/png";

/** Palette indices of an 8-bit indexed PNG, one row per image row. */
async function indexRows(path: string): Promise<number[][]> {
  const bytes = readFileSync(path);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const w = view.getUint32(16);
  const h = view.getUint32(20);
  if (bytes[24] !== 8 || bytes[25] !== 3) throw new Error(`${path} is not an 8-bit indexed PNG`);
  const idat: Uint8Array[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (type === "IDAT") idat.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const packed = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0));
  idat.reduce((offset, part) => (packed.set(part, offset), offset + part.length), 0);
  const raw = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
  const rows: number[][] = [];
  let prev: number[] = new Array<number>(w).fill(0);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (w + 1)]!;
    const row: number[] = [];
    for (let x = 0; x < w; x++) {
      const left = row[x - 1] ?? 0;
      const up = prev[x]!;
      const upLeft = prev[x - 1] ?? 0;
      const p = left + up - upLeft;
      const paeth = Math.abs(p - left) <= Math.abs(p - up) && Math.abs(p - left) <= Math.abs(p - upLeft) ? left : Math.abs(p - up) <= Math.abs(p - upLeft) ? up : upLeft;
      const predictor = [0, left, up, (left + up) >> 1, paeth][filter]!;
      row.push((raw[y * (w + 1) + 1 + x]! + predictor) & 255);
    }
    rows.push(row);
    prev = row;
  }
  return rows;
}

describe("character art", () => {
  for (const m of Object.values(CHARACTER_MODELS)) {
    it(`${m.key} is a ${m.slices}-slice strip of ${m.frameW}x${m.frameH}`, () => {
      expect(pngSize(`public/art/${m.key}.png`)).toEqual({ w: m.frameW * m.slices, h: m.frameH });
      expect(m.frameW).toBeLessThanOrEqual(24);
      expect(m.frameH).toBeLessThanOrEqual(24);
      expect(m.slices).toBeLessThanOrEqual(32);
    });
  }

  // Walking splits every leg slice into a top and a bottom half at the middle: nothing may straddle that line.
  for (const m of Object.values(CHARACTER_MODELS)) {
    if (!("legs" in m)) continue;
    const { legs } = m;
    it(`${m.key} keeps the two middle rows of its ${legs.slices} leg slices empty`, async () => {
      const rows = await indexRows(`public/art/${m.key}.png`);
      const mid = m.frameH / 2;
      // Guards against a decoder that returns blanks: the feet in slice 0 must be there.
      expect(rows.some((row) => row.slice(0, m.frameW).some((index) => index !== 0))).toBe(true);
      for (let slice = 0; slice < legs.slices; slice++) {
        for (const y of [mid - 1, mid]) {
          for (let x = legs.fromX; x < m.frameW; x++) expect(rows[y]![slice * m.frameW + x], `${m.key} slice ${slice} x ${x} y ${y}`).toBe(0);
        }
      }
    });
  }

  // A new creature must not ship as a byte copy of the model it was stubbed from.
  for (const m of [CHARACTER_MODELS.frostImp, CHARACTER_MODELS.iceShaman, CHARACTER_MODELS.yeti, CHARACTER_MODELS.snowWolf, CHARACTER_MODELS.frostGiant, CHARACTER_MODELS.iceShard, CHARACTER_MODELS.snowball, CHARACTER_MODELS.flameDancer, CHARACTER_MODELS.paladin, CHARACTER_MODELS.sword, CHARACTER_MODELS.swordThorn, CHARACTER_MODELS.swordKings, CHARACTER_MODELS.swordEmber, CHARACTER_MODELS.swordFrost, CHARACTER_MODELS.swordVenom, CHARACTER_MODELS.sandRaider, CHARACTER_MODELS.scorpion, CHARACTER_MODELS.dustMage, CHARACTER_MODELS.mummy, CHARACTER_MODELS.sandTyrant, CHARACTER_MODELS.sandBolt]) {
    it(`${m.key} has its own art`, async () => {
      const own = JSON.stringify(await indexRows(`public/art/${m.key}.png`));
      for (const other of Object.values(CHARACTER_MODELS)) {
        if (other.key === m.key || other.frameW !== m.frameW) continue;
        expect(JSON.stringify(await indexRows(`public/art/${other.key}.png`)), `same pixels as ${other.key}`).not.toBe(own);
      }
    });
  }

  // A sword must not be another one recoloured: the outlines seen from above have to differ too.
  it("gives every sword its own silhouette", async () => {
    const swords = Object.values(CHARACTER_MODELS).filter((m) => m.key.startsWith("sword"));
    const shapes = await Promise.all(
      swords.map(async (m) => (await indexRows(`public/art/${m.key}.png`)).map((row) => row.map((i) => (i === 0 ? "." : "#")).join("")).join("\n")),
    );
    expect(swords).toHaveLength(6);
    expect(new Set(shapes).size).toBe(6);
  });

  // Nor may a crypt creature, or a new hero, be an older body recoloured: the outline of every slice has to differ.
  it.each(["skeleton", "ghoul", "boneArcher", "bloatedCorpse", "boneLich", "boneArrow", "warden", "stormCaller"] as const)("%s has its own silhouette", async (key) => {
    const mask = async (name: string): Promise<string> => (await indexRows(`public/art/${name}.png`)).map((row) => row.map((i) => (i === 0 ? "." : "#")).join("")).join("");
    const own = await mask(key);
    for (const other of Object.values(CHARACTER_MODELS)) {
      if (other.key === key || other.frameW !== CHARACTER_MODELS[key].frameW) continue;
      const theirs = await mask(other.key);
      // More than a stray pixel: at least half a row of every slice has to differ.
      let differ = 0;
      for (let i = 0; i < Math.max(own.length, theirs.length); i++) if (own[i] !== theirs[i]) differ++;
      expect(differ, `outline too close to ${other.key}`).toBeGreaterThanOrEqual((CHARACTER_MODELS[key].frameW * CHARACTER_MODELS[key].slices) / 2);
    }
  });

  for (const img of Object.values(CHARACTER_IMAGES)) {
    it(`${img.key} is ${img.w}x${img.h}, cut into ${img.frameW}x${img.frameH} frames`, () => {
      expect(pngSize(`public/art/${img.key}.png`)).toEqual({ w: img.w, h: img.h });
      expect(img.w % img.frameW).toBe(0);
      expect(img.h % img.frameH).toBe(0);
    });
  }

  it("gives every icon id its own drawn frame of the icons sheet", async () => {
    const { w, frameW } = CHARACTER_IMAGES.icons;
    const frames = Object.values(ICON).flatMap((v): number[] => (typeof v === "number" ? [v] : Object.values(v)));
    expect([...frames].sort((a, b) => a - b)).toEqual(Array.from({ length: w / frameW }, (_, i) => i));
    const rows = await indexRows("public/art/icons.png");
    const pictures = frames.map((f) => JSON.stringify(rows.map((row) => row.slice(f * frameW, (f + 1) * frameW))));
    expect(new Set(pictures).size).toBe(frames.length);
  });
});
