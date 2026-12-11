import { readFileSync } from "node:fs";

/** Width and height from a PNG file's IHDR chunk. */
export function pngSize(path: string): { w: number; h: number } {
  const bytes = readFileSync(path);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to));
  if (text(1, 4) !== "PNG" || text(12, 16) !== "IHDR") throw new Error(`${path} is not a PNG`);
  return { w: view.getUint32(16), h: view.getUint32(20) };
}
