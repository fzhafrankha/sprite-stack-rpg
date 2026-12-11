import type Phaser from "phaser";
import { clearFrame, composite, createFrame, createFx, type Frame, type Fx, type FxModule } from "pixelfx";
import * as spinSlash from "pixelfx/fx/melee/spin-slash";
import * as swordSlash from "pixelfx/fx/melee/sword-slash";
import * as hitSpark from "pixelfx/fx/impacts/hit-spark";
import * as poof from "pixelfx/fx/spawn/poof";
import { clampDelta } from "../game/time";
import { admit, MAX_FX } from "./pool";

export type FxName = "slash" | "spin" | "hit" | "poof";

/** lift: height above the feet of the point the effect turns around when it is aimed. */
const EFFECTS: Record<FxName, { mod: FxModule; lift: number }> = {
  slash: { mod: swordSlash, lift: 26 },
  spin: { mod: spinSlash, lift: 17 },
  hit: { mod: hitSpark, lift: 20 },
  poof: { mod: poof, lift: 17 },
};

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

interface LiveFx {
  key: string;
  fx: Fx;
  frame: Frame;
  pixels: ImageData;
  texture: Phaser.Textures.CanvasTexture;
  image: Phaser.GameObjects.Image;
}

// Texture keys are global to the game, so the counter is shared by every manager.
let nextId = 0;

export class FxManager {
  private readonly live: LiveFx[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.once("shutdown", () => this.clear());
  }

  /** (x, y) is the point on the ground; angle aims the effect, 0 being to the right. */
  play(name: FxName, x: number, y: number, angle = 0): void {
    const place = placeFx(name, angle);
    const key = `fx-${nextId++}`;
    const texture = this.scene.textures.createCanvas(key, place.w, place.h);
    if (!texture) return;

    const entry: LiveFx = {
      key,
      fx: createFx(EFFECTS[name].mod, { x: place.tx, y: place.ty, angle: place.angle, flip: place.flip }),
      frame: createFrame(place.w, place.h, place.left, place.top),
      pixels: texture.context.createImageData(place.w, place.h),
      texture,
      image: this.scene.add
        .image(Math.round(x) + place.left, Math.round(y) + place.top, key)
        .setOrigin(0, 0)
        .setDepth(y),
    };
    this.render(entry);

    const evicted = admit(this.live, entry, MAX_FX);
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
      } else {
        this.render(entry);
      }
    }
  }

  clear(): void {
    for (const entry of this.live.splice(0)) this.dispose(entry);
  }

  private render({ fx, frame, pixels, texture }: LiveFx): void {
    fx.draw(clearFrame(frame));
    composite(frame, pixels.data, null);
    texture.context.putImageData(pixels, 0, 0);
    texture.refresh();
  }

  private dispose({ image, key }: LiveFx): void {
    image.destroy();
    this.scene.textures.remove(key);
  }
}
