import type Phaser from "phaser";
import { clearFrame, composite, createFrame, createFx, type Frame, type Fx, type FxModule } from "pixelfx";
import * as spinSlash from "pixelfx/fx/melee/spin-slash";
import * as swordSlash from "pixelfx/fx/melee/sword-slash";
import * as hitSpark from "pixelfx/fx/impacts/hit-spark";
import * as poof from "pixelfx/fx/spawn/poof";
import * as spellCharge from "pixelfx/fx/arcane/spell-charge";
import * as frostNova from "pixelfx/fx/ice/frost-nova";
import * as fireRing from "pixelfx/fx/fire/fire-ring";
import * as thunderclap from "pixelfx/fx/lightning/thunderclap";
import * as zapHit from "pixelfx/fx/lightning/zap-hit";
import * as groundSlam from "pixelfx/fx/impacts/ground-slam";
import * as heavyLanding from "pixelfx/fx/impacts/heavy-landing";
import * as critHit from "pixelfx/fx/impacts/crit-hit";
import * as healAoe from "pixelfx/fx/holy/heal-aoe";
import * as divineShield from "pixelfx/fx/holy/divine-shield";
import * as sunburst from "pixelfx/fx/holy/sunburst";
import * as featherBurst from "pixelfx/fx/holy/feather-burst";
import * as snowflakeBurst from "pixelfx/fx/ice/snowflake-burst";
import { DEPTH } from "../render/depth";
import type { Vec } from "../types/shared";
import { clampDelta } from "../game/time";
import { bolt, dirt } from "./graveFx";
import { beam, burstThorn, chest, flame, hitEmber, hitFrost, hitGold, hitSteel, hitThorn, hitVenom, impact, phase, slam } from "./primitives";
import { admit, MAX_FX } from "./pool";

export type FxName =
  | "slash"
  | "spin"
  | "hit"
  | "poof"
  | "bolt"
  | "dirt"
  | "slam"
  | "impact"
  | "chest"
  | "beam"
  | "phase"
  | "flame"
  | "hitSteel"
  | "hitThorn"
  | "burstThorn"
  | "hitGold"
  | "hitEmber"
  | "hitFrost"
  | "hitVenom"
  // Skill casts, straight from the library.
  | "charge"
  | "nova"
  | "inferno"
  | "clap"
  | "quake"
  | "grace"
  | "landing"
  | "bubble"
  | "burst"
  | "feathers"
  | "flake"
  | "crit"
  | "zap";

interface FxSpec {
  mod: FxModule;
  lift: number;
  behind: boolean;
  keep?: boolean;
  stagger?: boolean;
  /** A big library module: drawn small and scaled up, and only one is alive at a time. */
  large?: boolean;
  /** Each frame pixel covers this many on screen. */
  scale?: number;
  /** Redraws per second, if fewer than the module's. */
  fps?: number;
  /** Seconds of the module's own lead-in left out, so the hit stop holds a picture and not an empty charge. */
  skip?: number;
  /** Drawn on the ground, under every character and warning, so it hides neither however big it is. */
  under?: boolean;
  /** Seconds until it fades out, if before the module ends. */
  life?: number;
  /** The frame drawn, if not the module's whole one; what falls outside is clipped. */
  box?: { size: [number, number]; origin: [number, number] };
  /** From the point it is played at to the effect's own origin, in screen pixels. */
  offset?: [number, number];
  options?: object;
}

/** Stands in for the library's dummy, which some modules would otherwise light or paint white. */
const NOBODY = { mask: { w: 0, h: 0, data: new Uint8Array(0) }, x: 0, y: 0 };

/** The nova's ice, a step darker than the library's: on white the pale Frost Warden was lost. */
const DEEP_FROST = ["#070a1c", "#0d1230", "#151a3d", "#212f6b", "#2c58aa", "#3a8bd8", "#62c8f4", "#a6ecff"];

/** The settings every large one shares. */
const LARGE = { lift: 0, behind: false, under: true, large: true, keep: true, scale: 2, fps: 20 } as const;

/**
 * lift: height above the feet of the point the effect turns around when it is aimed.
 * behind: the effect has a back layer that must be drawn behind the character.
 * keep: not dropped to make room for newer effects.
 * stagger: comes in crowds, so those alive together take turns to redraw.
 */
export const EFFECTS: Readonly<Record<FxName, FxSpec>> = {
  slash: { mod: swordSlash, lift: 26, behind: false },
  // Cut to 128x104, so it is no second large effect beside the ground slam; only ever played level or mirrored.
  spin: { mod: spinSlash, lift: 17, behind: true, box: { size: [128, 104], origin: [64, 84] } },
  hit: { mod: hitSpark, lift: 20, behind: false },
  poof: { mod: poof, lift: 17, behind: true },
  bolt: { mod: bolt, lift: 0, behind: false, keep: true, stagger: true },
  dirt: { mod: dirt, lift: 0, behind: false, stagger: true },
  slam: { mod: slam, lift: 0, behind: false },
  impact: { mod: impact, lift: 0, behind: false, stagger: true },
  chest: { mod: chest, lift: 0, behind: false },
  beam: { mod: beam, lift: 0, behind: false, keep: true },
  phase: { mod: phase, lift: 0, behind: false },
  flame: { mod: flame, lift: 0, behind: false },
  hitSteel: { mod: hitSteel, lift: 0, behind: false },
  hitThorn: { mod: hitThorn, lift: 0, behind: false },
  burstThorn: { mod: burstThorn, lift: 0, behind: false },
  hitGold: { mod: hitGold, lift: 0, behind: false },
  hitEmber: { mod: hitEmber, lift: 0, behind: false },
  hitFrost: { mod: hitFrost, lift: 0, behind: false },
  hitVenom: { mod: hitVenom, lift: 0, behind: false },
  nova: { ...LARGE, mod: frostNova, skip: 0.3, life: 1.1, box: { size: [128, 104], origin: [64, 76] }, options: { actor: NOBODY, light: 0.3, palette: DEEP_FROST } },
  inferno: { ...LARGE, mod: fireRing, skip: 0.22, life: 1.2, box: { size: [104, 80], origin: [52, 56] }, options: { actor: NOBODY, light: 0.6 } },
  clap: { ...LARGE, mod: thunderclap, skip: 0.1, life: 0.8, box: { size: [128, 104], origin: [64, 80] }, options: { actor: NOBODY, light: 0.7 } },
  quake: { ...LARGE, mod: groundSlam, skip: 0.02, life: 0.8, box: { size: [112, 96], origin: [56, 72] }, options: { light: 0.6 } },
  grace: { ...LARGE, mod: healAoe, skip: 0.65, life: 1, box: { size: [96, 80], origin: [48, 56] }, options: { light: 0.35 } },
  charge: { mod: spellCharge, lift: 0, behind: false, under: true, fps: 20, skip: 0.25, life: 0.15, box: { size: [110, 96], origin: [50, 78] }, offset: [-13, 13], options: { actor: NOBODY } },
  landing: { mod: heavyLanding, lift: 0, behind: false, under: true, fps: 20, life: 0.7, box: { size: [136, 48], origin: [68, 32] }, options: { actor: NOBODY } },
  bubble: { mod: divineShield, lift: 0, behind: true, keep: true, fps: 20, offset: [0, 10], options: { actor: NOBODY, radius: 22 } },
  burst: { mod: sunburst, lift: 0, behind: false, under: true, fps: 20, life: 0.4, offset: [0, -12] },
  feathers: { mod: featherBurst, lift: 0, behind: false, under: true, fps: 20, life: 0.8, box: { size: [120, 112], origin: [60, 56] }, offset: [0, -10] },
  flake: { mod: snowflakeBurst, lift: 0, behind: false, under: true, fps: 20, life: 0.9, box: { size: [128, 112], origin: [64, 80] }, offset: [0, 12] },
  crit: { mod: critHit, lift: 0, behind: false, stagger: true, fps: 20, life: 0.3, box: { size: [64, 64], origin: [32, 46] }, options: { height: 14 } },
  zap: { mod: zapHit, lift: 0, behind: false, stagger: true, fps: 20, skip: 0.12, life: 0.35, box: { size: [72, 72], origin: [36, 52] } },
};

/** Turns taken by staggered effects: a 20 fps effect lasts three updates of a 60 Hz display per frame. */
const STAGGER_TURNS = 3;

/** Above the ground and its decals, below hazard fills, shadows and characters. */
const GROUND_FX_DEPTH = DEPTH.SHADOW - 0.2;

/** Depth offset that puts the two layers on either side of a character standing at the same y. */
const LAYER_OFFSET = 0.5;

export interface Placement {
  /** Effect origin, painter angle and mirroring, relative to the feet position given to play(). */
  tx: number;
  ty: number;
  angle: number;
  flip: boolean;
  /** Frame rectangle relative to the same position. */
  left: number;
  top: number;
  w: number;
  h: number;
}

export function placeFx(name: FxName, aim: number): Placement {
  const { mod, lift, box = mod.meta } = EFFECTS[name];
  const [width, height] = box.size;
  const [originX, originY] = box.origin;
  // Aiming left mirrors the effect, otherwise it would be drawn upside down.
  const flip = Math.cos(aim) < -1e-9;
  const angle = flip ? aim - Math.PI : aim;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const side = flip ? -1 : 1;
  const tx = lift * (0 - sin);
  const ty = lift * (cos - 1);

  const xs: number[] = [];
  const ys: number[] = [];
  for (const x of [-originX, width - originX]) {
    for (const y of [-originY, height - originY]) {
      xs.push(tx + x * side * cos - y * sin);
      ys.push(ty + x * side * sin + y * cos);
    }
  }
  const left = Math.floor(Math.min(...xs));
  const top = Math.floor(Math.min(...ys));
  const w = Math.ceil(Math.max(...xs)) - left;
  const h = Math.ceil(Math.max(...ys)) - top;
  return { tx, ty, angle, flip, left, top, w, h };
}

interface Layer {
  /** Undefined draws back and front together. */
  side: "back" | "front" | undefined;
  key: string;
  pixels: ImageData;
  texture: Phaser.Textures.CanvasTexture;
  image: Phaser.GameObjects.Image;
}

interface LiveFx {
  fx: Fx;
  frame: Frame;
  layers: Layer[];
  keep: boolean;
  stagger: boolean;
  large: boolean;
  /** Seconds lived, and at which it is told to fade. */
  age: number;
  life: number;
  /** Moves the pictures after whoever the effect belongs to. */
  follow: (() => void) | null;
  /** Seconds between redraws, and seconds gathered since the last one. */
  step: number;
  pending: number;
}

// Texture keys are global to the game, so the counter is shared by every manager.
let nextId = 0;

export class FxManager {
  private readonly live: LiveFx[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.once("shutdown", () => this.clear());
  }

  /**
   * (x, y) is the point on the ground; angle aims the effect, 0 being to the right.
   * depth is for an effect drawn above the ground point it belongs to.
   * options recolour or resize a library effect (palette, sparks, reach).
   * life cuts it off after that many seconds; follow is who it stays on as they move.
   * Returns what removes the effect early; a looping one otherwise stays until clear().
   */
  play(name: FxName, x: number, y: number, angle = 0, depth = y, options: object = {}, extra: { life?: number; follow?: Vec } = {}): () => void {
    const { mod, behind, keep = false, stagger = false, large = false, under = false, scale = 1, skip = 0, offset = [0, 0] } = EFFECTS[name];
    // Freed first: the phone never holds two large frames at once.
    if (large) for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i]!.large) this.dispose(this.live.splice(i, 1)[0]!);
    const place = placeFx(name, angle);
    const passes: [Layer["side"], number][] = behind
      ? [
          ["back", depth - LAYER_OFFSET],
          ["front", depth + LAYER_OFFSET],
        ]
      : [[undefined, under ? GROUND_FX_DEPTH : depth]];

    const layers: Layer[] = [];
    for (const [side, layerDepth] of passes) {
      const key = `fx-${nextId++}`;
      const texture = this.scene.textures.createCanvas(key, place.w, place.h);
      if (!texture) continue;
      const image = this.scene.add
        .image(Math.round(x) + offset[0] + place.left * scale, Math.round(y) + offset[1] + place.top * scale, key)
        .setOrigin(0, 0)
        .setDepth(layerDepth);
      if (scale !== 1) image.setScale(scale);
      layers.push({ side, key, texture, image, pixels: texture.context.createImageData(place.w, place.h) });
    }

    const step = 1 / (EFFECTS[name].fps ?? mod.meta.fps);
    // Turn 0 is drawn now; the others are first drawn one or two updates later.
    const turn = stagger ? this.live.filter((other) => other.stagger).length % STAGGER_TURNS : 0;
    const entry: LiveFx = {
      fx: createFx(mod, { ...EFFECTS[name].options, ...options, x: place.tx, y: place.ty, angle: place.angle, flip: place.flip }),
      frame: createFrame(place.w, place.h, place.left, place.top),
      layers,
      keep,
      stagger,
      large,
      age: 0,
      life: extra.life ?? EFFECTS[name].life ?? Infinity,
      follow: null,
      step,
      pending: turn && step * (1 - turn / STAGGER_TURNS),
    };
    const { follow } = extra;
    if (follow) {
      entry.follow = () => {
        layers.forEach(({ image }, i) => {
          image.setPosition(Math.round(follow.x) + offset[0] + place.left * scale, Math.round(follow.y) + offset[1] + place.top * scale);
          if (!under) image.setDepth(follow.y + (behind ? (i === 0 ? -LAYER_OFFSET : LAYER_OFFSET) : 0));
        });
      };
    }
    if (skip) entry.fx.update(skip);
    if (!turn) this.render(entry);

    const evicted = admit(this.live, entry, MAX_FX, (other) => other.keep);
    if (evicted) this.dispose(evicted);

    return () => {
      // Already ended, evicted or cleared: there is nothing left to free.
      const at = this.live.indexOf(entry);
      if (at < 0) return;
      this.live.splice(at, 1);
      this.dispose(entry);
    };
  }

  update(dtMs: number): void {
    const dt = clampDelta(dtMs) / 1000;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const entry = this.live[i]!;
      entry.age += dt;
      if (entry.age >= entry.life) entry.fx.stop();
      entry.fx.update(dt);
      if (entry.fx.done()) {
        this.live.splice(i, 1);
        this.dispose(entry);
        continue;
      }
      entry.follow?.();
      entry.pending += dt;
      // The tolerance keeps rounding in the sum from costing a whole display frame.
      if (entry.pending < entry.step - 1e-9) continue;
      entry.pending = Math.max(0, entry.pending - entry.step);
      this.render(entry);
    }
  }

  clear(): void {
    for (const entry of this.live.splice(0)) this.dispose(entry);
  }

  private render({ fx, frame, layers }: LiveFx): void {
    for (const { side, pixels, texture } of layers) {
      fx.draw(clearFrame(frame), side);
      composite(frame, pixels.data, null);
      texture.context.putImageData(pixels, 0, 0);
      texture.refresh();
    }
  }

  private dispose({ layers }: LiveFx): void {
    for (const { image, key } of layers) {
      image.destroy();
      this.scene.textures.remove(key);
    }
  }
}
