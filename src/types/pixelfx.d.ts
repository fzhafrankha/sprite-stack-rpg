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

  /** What an effect module's create() returns. */
  export interface FxImpl {
    update(dt: number): void;
    draw(p: Painter): void;
  }

  /** The namespace of one effect module, as imported from "pixelfx/fx/...". */
  export interface FxModule {
    meta: FxMeta;
    /** Library modules have it too; declared for the effects written here. */
    create?(options: FxOptions): FxImpl;
  }

  export interface Painter {
    circle(cx: number, cy: number, r: number, color: number): void;
  }

  export function hex(color: string): number;

  export class Rng {
    constructor(seed: number);
    range(min: number, max: number): number;
    chance(p: number): boolean;
    sign(): number;
    pick<T>(list: readonly T[]): T;
  }

  export const P: { DUST: number; GRIT: number };

  export class Particles {
    constructor(options: { rng: Rng; ground: () => number });
    spawn(kind: number, x: number, y: number, vx: number, vy: number, life: number, color: string, size: number): void;
    update(dt: number): void;
    draw(p: Painter): void;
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

declare module "pixelfx/fx/lightning/_lib" {
  export interface Bolt {
    paths: { pts: [number, number][]; w: number }[];
  }

  export function zigzag(
    R: import("pixelfx").Rng,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    jag: number,
    forks: number,
  ): Bolt;
  export function stroke(
    p: import("pixelfx").Painter,
    bolt: Bolt,
    brightness: number,
    ramp: readonly number[],
    scale: number,
    options: { hero: boolean; core: number; minY: number },
  ): void;
}

declare module "pixelfx/fx/*" {
  export const meta: import("pixelfx").FxMeta;
}
