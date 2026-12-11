// The part of the pixelfx Painter the effects written here use, beyond what src/types/pixelfx.d.ts declares.
import "pixelfx";

declare module "pixelfx" {
  interface Painter {
    circle(cx: number, cy: number, r: number, color: number, alpha: number): void;
    ellipse(cx: number, cy: number, rx: number, ry: number, color: number, alpha?: number): void;
    ring(cx: number, cy: number, r: number, width: number, color: number, alpha?: number): void;
    rect(x: number, y: number, w: number, h: number, color: number, alpha?: number): void;
    glow(x: number, y: number, r: number, color: number, strength?: number): void;
  }
}
