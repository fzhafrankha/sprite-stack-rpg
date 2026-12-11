import type Phaser from "phaser";
import { FEEL } from "../config/feel";
import { DEPTH } from "../render/depth";

/** Above every character, wall and canopy, whatever their y. */
export const OVERLAY_DEPTH = DEPTH.OVERLAY;

/** Enough for a spin through a crowd; past it the oldest number is reused. */
const MAX_NUMBERS = 12;

interface Floating {
  text: Phaser.GameObjects.Text;
  /** Where its target stood, before any stacking. */
  x: number;
  y: number;
  fromY: number;
  leftMs: number;
}

/** Rising, fading damage numbers. Pooled: every new Text would allocate a canvas. */
export class DamageNumbers {
  private readonly pool: Floating[];
  private next = 0;

  // The scene's display list destroys the texts on shutdown.
  constructor(scene: Phaser.Scene) {
    this.pool = Array.from({ length: MAX_NUMBERS }, () => ({
      text: scene.add
        .text(0, 0, "", { fontFamily: "monospace", fontSize: "9px", fontStyle: "bold", stroke: "#000", strokeThickness: 2 })
        .setOrigin(0.5, 1)
        .setDepth(OVERLAY_DEPTH + 1)
        .setVisible(false),
      x: 0,
      y: 0,
      fromY: 0,
      leftMs: 0,
    }));
  }

  /** (x, y) is the target's point on the ground. */
  show(amount: number, x: number, y: number, color: string): void {
    const item = this.pool[this.next]!;
    this.next = (this.next + 1) % this.pool.length;
    const crowd = this.pool.filter(
      (other) =>
        other !== item &&
        other.leftMs > FEEL.numberMs - FEEL.numberStackMs &&
        Math.abs(other.x - x) < FEEL.numberStackPx &&
        Math.abs(other.y - y) < FEEL.numberStackPx,
    ).length;
    item.x = x;
    item.y = y;
    item.fromY = y - FEEL.numberLift - crowd * FEEL.numberStackPx;
    item.leftMs = FEEL.numberMs;
    // setColor redraws the text, as setText does, so only on a change.
    if (item.text.style.color !== color) item.text.setColor(color);
    item.text
      .setText(String(amount))
      .setPosition(Math.round(x), Math.round(item.fromY))
      .setAlpha(1)
      .setVisible(true);
  }

  update(dtMs: number): void {
    for (const item of this.pool) {
      if (item.leftMs <= 0) continue;
      item.leftMs -= dtMs;
      const t = Math.min(1, 1 - item.leftMs / FEEL.numberMs);
      item.text
        .setY(Math.round(item.fromY - FEEL.numberRisePx * t))
        .setAlpha(1 - t * t)
        .setVisible(item.leftMs > 0);
    }
  }
}

/** Health bar centred above a character: red for what is left, white for what was just lost. */
export function drawBar(g: Phaser.GameObjects.Graphics, x: number, y: number, hp: number, chunk: number, maxHp: number): void {
  const { barW: w, barH: h, barLift } = FEEL;
  const left = Math.round(x - w / 2);
  const top = Math.round(y - barLift);
  g.fillStyle(0x1a1c2c).fillRect(left - 1, top - 1, w + 2, h + 2);
  g.fillStyle(0xffffff).fillRect(left, top, Math.ceil((w * chunk) / maxHp), h);
  g.fillStyle(0xb13e53).fillRect(left, top, Math.ceil((w * hp) / maxHp), h);
}

/** Whether a windup warning is lit: with flashes off it stays lit, instead of blinking. */
export function warnLit(flash: boolean, timerMs: number): boolean {
  return !flash || Math.floor(timerMs / FEEL.blinkMs) % 2 === 0;
}
