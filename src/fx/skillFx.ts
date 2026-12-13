import type Phaser from "phaser";
import { FEEL } from "../config/feel";
import { DEPTH } from "../render/depth";
import type { Vec } from "../types/shared";

type Look = { flash: boolean; reducedMotion: boolean };

/** A bolt's corner points from a to b: the ends exact, the inner ones pushed to alternating sides. Same seed, same shape. */
export function jagged(a: Vec, b: Vec, seed: number): Vec[] {
  const { segmentPx, jagPx } = FEEL.chain;
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = Math.hypot(dx, dy) || 1;
  const parts = Math.max(2, Math.ceil(length / segmentPx));
  return Array.from({ length: parts + 1 }, (_, i) => {
    if (i === 0) return a;
    if (i === parts) return b;
    const noise = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
    const off = (i % 2 === 0 ? 1 : -1) * jagPx * (0.4 + 0.6 * (noise - Math.floor(noise)));
    return { x: a.x + (dx * i) / parts - (dy / length) * off, y: a.y + (dy * i) / parts + (dx / length) * off };
  });
}

/** Which shape of the bolt shows at this age; it only changes when both flashes and motion are on. */
export function noiseStep(ageMs: number, { flash, reducedMotion }: Look): number {
  return flash && !reducedMotion ? Math.floor(ageMs / FEEL.chain.flickerMs) : 0;
}

/** Lightning and ice drawn as plain shapes on one reused Graphics: cheap on a phone, however many are struck. */
export class SkillFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private bolt: { points: Vec[]; ageMs: number; tier: number } | null = null;
  private nova: { at: Vec; radius: number; ageMs: number } | null = null;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(DEPTH.TELEGRAPH);
  }

  /** points: the caster, then every struck enemy in order. */
  chain(points: Vec[], tier = 0): void {
    this.bolt = { points, ageMs: 0, tier };
  }

  /** A ring of ice spikes round the caster. */
  frostNova(at: Vec, radius: number): void {
    this.nova = { at: { x: at.x, y: at.y }, radius, ageMs: 0 };
  }

  update(dtMs: number): void {
    if (this.bolt && (this.bolt.ageMs += dtMs) >= FEEL.chain.ms + this.bolt.tier * FEEL.chain.msPerTier) this.bolt = null;
    if (this.nova && (this.nova.ageMs += dtMs) >= FEEL.spikes.novaMs) this.nova = null;
  }

  /** frozen: the feet of every enemy held in ice this frame. */
  draw(frozen: readonly Vec[], look: Look): void {
    const g = this.g.clear();
    const { novaCount, novaHeight, heldHeight, heldOffsets } = FEEL.spikes;
    if (this.nova) {
      const { at, radius, ageMs } = this.nova;
      // Spikes shoot up in the first quarter; with reducedMotion they are simply there.
      const grown = look.reducedMotion ? 1 : Math.min(1, (ageMs * 4) / FEEL.spikes.novaMs);
      for (let i = 0; i < novaCount; i++) {
        const angle = (i / novaCount) * Math.PI * 2;
        this.spike(at.x + Math.cos(angle) * radius, at.y + Math.sin(angle) * radius, novaHeight * grown);
      }
    }
    for (const { x, y } of frozen) for (const [dx, dy, share] of heldOffsets) this.spike(x + dx, y + dy, heldHeight * share);
    if (this.bolt) this.drawBolt(this.bolt, look);
  }

  private spike(x: number, y: number, height: number): void {
    const { halfWidth, color, edge } = FEEL.spikes;
    this.g.fillStyle(color, 0.95).fillTriangle(x - halfWidth, y, x + halfWidth, y, x, y - height);
    this.g.lineStyle(1, edge, 1).lineBetween(x, y - height, x + halfWidth, y);
  }

  private drawBolt({ points, ageMs, tier }: { points: Vec[]; ageMs: number; tier: number }, look: Look): void {
    const { lift, glow, core, ms, msPerTier, widthPerTier } = FEEL.chain;
    const thicker = tier * widthPerTier;
    const step = noiseStep(ageMs, look);
    const alpha = 1 - (ageMs / (ms + tier * msPerTier)) ** 2;
    const up = ({ x, y }: Vec): Vec => ({ x, y: y - lift });
    const lines = points.slice(1).map((to, i) => jagged(up(points[i]!), up(to), step * 17 + i + 1));
    for (const [width, color] of [[4, glow], [1.5, core]] as const) {
      this.g.lineStyle(width + thicker, color, alpha);
      for (const line of lines) for (let i = 1; i < line.length; i++) this.g.lineBetween(line[i - 1]!.x, line[i - 1]!.y, line[i]!.x, line[i]!.y);
    }
    // A spark where each jump lands.
    this.g.fillStyle(core, alpha);
    for (const to of points.slice(1)) this.g.fillCircle(to.x, to.y - lift, 3 + thicker);
  }
}
