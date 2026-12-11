// pixelfx ships plain JavaScript. Only the API this game calls is declared.

declare module "pixelfx" {
  export interface Frame {
    w: number;
    h: number;
    ox: number;
    oy: number;
    color: Uint32Array;
    light: Uint32Array;
  }

  export interface FxMeta {
    size: [number, number];
    origin: [number, number];
    duration: number;
    loop: boolean;
    fps: number;
  }

  /** The namespace of one effect module, as imported from "pixelfx/fx/...". */
  export interface FxModule {
    meta: FxMeta;
  }

  export interface FxOptions {
    x?: number;
    y?: number;
    flip?: boolean;
    angle?: number;
    seed?: number;
    light?: number;
  }

  export interface Fx {
    update(dt: number): void;
    draw(frame: Frame, layer?: "back" | "front"): void;
    done(): boolean;
    stop(): void;
  }

  export function createFrame(w: number, h: number, ox?: number, oy?: number): Frame;
  export function clearFrame(f: Frame): Frame;
  export function createFx(mod: FxModule, opts?: FxOptions): Fx;
  export function composite(
    frame: Frame,
    out: Uint8ClampedArray,
    bg?: number | Uint32Array | null,
    lightK?: number,
  ): Uint8ClampedArray;
}

declare module "pixelfx/fx/*" {
  export const meta: import("pixelfx").FxMeta;
}
