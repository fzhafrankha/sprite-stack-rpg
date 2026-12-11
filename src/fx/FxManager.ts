import type Phaser from "phaser";
import { clearFrame, composite, createFrame, createFx, type Frame, type Fx, type FxModule } from "pixelfx";
import * as spinSlash from "pixelfx/fx/melee/spin-slash";
import * as swordSlash from "pixelfx/fx/melee/sword-slash";
import * as hitSpark from "pixelfx/fx/impacts/hit-spark";
import * as poof from "pixelfx/fx/spawn/poof";
// shortcut: oversize, E replaces with primitives (frost-nova 288x192).
import * as frostNova from "pixelfx/fx/ice/frost-nova";
// shortcut: oversize, E replaces with primitives (ground-slam 288x208).
import * as groundSlam from "pixelfx/fx/impacts/ground-slam";
import * as bluntHit from "pixelfx/fx/impacts/blunt-hit";
// shortcut: oversize, E replaces with primitives (chest-open 176x112).
import * as chestOpen from "pixelfx/fx/pickups/chest-open";
// shortcut: oversize, E replaces with primitives (loot-beam 96x176). It loops: stop() it or it lives until evicted.
import * as lootBeam from "pixelfx/fx/pickups/loot-beam";
// shortcut: oversize, E replaces with primitives (implosion 208x184).
import * as implosion from "pixelfx/fx/explosions/implosion";
// shortcut: oversize, E replaces with primitives (flame-pillar 184x256).
import * as flamePillar from "pixelfx/fx/fire/flame-pillar";
import { clampDelta } from "../game/time";
import { bolt, dirt } from "./graveFx";
import { admit, MAX_FX } from "./pool";

export type FxName =
  | "slash"
  | "spin"
  | "hit"
  | "poof"
  | "bolt"
  | "dirt"
  | "frost"
  | "slam"
  | "impact"
  | "chest"
  | "beam"
  | "phase"
  | "flame";

/**
 * lift: height above the feet of the point the effect turns around when it is aimed.
 * behind: the effect has a back layer that must be drawn behind the character.
 * keep: not dropped to make room for newer effects.
 * stagger: comes in crowds, so those alive together take turns to redraw.
 */
const EFFECTS: Record<FxName, { mod: FxModule; lift: number; behind: boolean; keep?: boolean; stagger?: boolean }> = {
  slash: { mod: swordSlash, lift: 26, behind: false },
  spin: { mod: spinSlash, lift: 17, behind: true },
  hit: { mod: hitSpark, lift: 20, behind: false },
  poof: { mod: poof, lift: 17, behind: true },
  bolt: { mod: bolt, lift: 0, behind: false, keep: true, stagger: true },
  dirt: { mod: dirt, lift: 0, behind: false, stagger: true },
  frost: { mod: frostNova, lift: 0, behind: true },
  slam: { mod: groundSlam, lift: 0, behind: true },
  impact: { mod: bluntHit, lift: 0, behind: false },
  chest: { mod: chestOpen, lift: 0, behind: true },
  beam: { mod: lootBeam, lift: 0, behind: true, keep: true },
  phase: { mod: implosion, lift: 0, behind: false },
  flame: { mod: flamePillar, lift: 0, behind: true },
};

/** Turns taken by staggered effects: a 20 fps effect lasts three updates of a 60 Hz display per frame. */
const STAGGER_TURNS = 3;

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
  const { mod, lift } = EFFECTS[name];
  const [width, height] = mod.meta.size;
  const [originX, originY] = mod.meta.origin;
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
   */
  play(name: FxName, x: number, y: number, angle = 0, depth = y): void {
    const { mod, behind, keep = false, stagger = false } = EFFECTS[name];
    const place = placeFx(name, angle);
    const passes: [Layer["side"], number][] = behind
      ? [
          ["back", depth - LAYER_OFFSET],
          ["front", depth + LAYER_OFFSET],
        ]
      : [[undefined, depth]];

    const layers: Layer[] = [];
    for (const [side, layerDepth] of passes) {
      const key = `fx-${nextId++}`;
      const texture = this.scene.textures.createCanvas(key, place.w, place.h);
      if (!texture) continue;
      const image = this.scene.add
        .image(Math.round(x) + place.left, Math.round(y) + place.top, key)
        .setOrigin(0, 0)
        .setDepth(layerDepth);
      layers.push({ side, key, texture, image, pixels: texture.context.createImageData(place.w, place.h) });
    }

    const step = 1 / mod.meta.fps;
    // Turn 0 is drawn now; the others are first drawn one or two updates later.
    const turn = stagger ? this.live.filter((other) => other.stagger).length % STAGGER_TURNS : 0;
    const entry: LiveFx = {
      fx: createFx(mod, { x: place.tx, y: place.ty, angle: place.angle, flip: place.flip }),
      frame: createFrame(place.w, place.h, place.left, place.top),
      layers,
      keep,
      stagger,
      step,
      pending: turn && step * (1 - turn / STAGGER_TURNS),
    };
    if (!turn) this.render(entry);

    const evicted = admit(this.live, entry, MAX_FX, (other) => other.keep);
    if (evicted) this.dispose(evicted);
  }

  update(dtMs: number): void {
    const dt = clampDelta(dtMs) / 1000;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const entry = this.live[i]!;
      entry.fx.update(dt);
      if (entry.fx.done()) {
        this.live.splice(i, 1);
        this.dispose(entry);
        continue;
      }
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
