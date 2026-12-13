import type Phaser from "phaser";
import { FEEL, type ShowLayer, type SkillShowDef } from "../config/feel";
import { DEPTH } from "../render/depth";
import type { Settings, SkillId, Vec } from "../types/shared";
import { EFFECTS, type FxManager } from "./FxManager";

export interface SkillWeight {
  shake: { ms: number; intensity: number } | null;
  tint: { alpha: number; ms: number } | null;
}

/** How hard a cast of this skill tier hits the screen, as far as the settings allow. */
export function skillWeight(tier: number, { shake, flash, reducedMotion }: Settings): SkillWeight {
  const { shake: s, tint: t, calm } = FEEL.skillShow;
  const share = reducedMotion ? calm : 1;
  return {
    shake: shake ? { ms: s.ms[tier]!, intensity: s.intensity[tier]! * share } : null,
    tint: flash ? { alpha: t.alpha[tier]! * share, ms: t.ms[tier]! } : null,
  };
}

/** The pictures one cast of this skill shows at this tier and with these settings. */
export function showLayers(skill: SkillId, tier: number, { flash, reducedMotion }: Settings): ShowLayer[] {
  return FEEL.skillShow.skills[skill].layers.filter(
    ({ from = 0, to = 3, extra, flashy }) => tier >= from && tier <= to && !(extra && reducedMotion) && !(flashy && !flash),
  );
}

/** Everything a skill cast shows besides the rules' own pictures. Its time stands still in pause and hit stop. */
export class SkillShow {
  private readonly tint: Phaser.GameObjects.Rectangle;
  private queue: { leftMs: number; run: () => void }[] = [];
  private glow: { alpha: number; ms: number; leftMs: number } | null = null;
  private hit: SkillShowDef["hit"];
  private impactsLeft = 0;
  private coverLeftMs = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly fx: Pick<FxManager, "play">,
    private readonly settings: () => Settings,
  ) {
    // Under the darkness, so it never lights the crypt. Wider than the screen, so a shake shows no edge.
    const { width, height } = scene.scale;
    this.tint = scene.add
      .rectangle(width / 2, height / 2, width * 1.1, height * 1.1, 0xffffff)
      .setScrollFactor(0)
      .setDepth(DEPTH.DARK - 1)
      .setAlpha(0);
  }

  /** strikes: where a chain struck, in jump order. radius and shieldMs are the hero's skill numbers. */
  cast(skill: SkillId, tier: number, hero: Vec, strikes: readonly Vec[], radius: number, shieldMs: number): void {
    const settings = this.settings();
    const def = FEEL.skillShow.skills[skill];
    this.hit = def.hit;
    this.impactsLeft = def.hit ? FEEL.skillShow.impacts[tier]! : 0;
    this.coverLeftMs = Math.max(FEEL.skillShow.coverMs, shieldMs);
    const { shake, tint } = skillWeight(tier, settings);
    // Not forced: the stronger shake of a falling boss goes over it.
    if (shake) this.scene.cameras.main.shake(shake.ms, shake.intensity);
    this.glow = tint && { ...tint, leftMs: tint.ms };
    if (tint) this.tint.setFillStyle(def.tint);
    const first = strikes[0] && { x: strikes[0].x, y: strikes[0].y };
    for (const layer of showLayers(skill, tier, settings)) {
      const at = (layer.atStrike && first) || { x: hero.x, y: hero.y };
      const run = (): void => this.play(layer, layer.follow ? hero : at, radius, shieldMs);
      const leftMs = (layer.delayMs ?? 0) + (layer.shield === "end" ? shieldMs : 0);
      if (leftMs > 0) this.queue.push({ leftMs, run });
      else run();
    }
  }

  /** The burst on one struck enemy. False once the cast has spent its share, or if its skill has none. */
  impact(at: Vec): boolean {
    if (!this.hit || this.impactsLeft <= 0) return false;
    this.impactsLeft--;
    this.fx.play(this.hit.fx, at.x, at.y, 0, at.y, { palette: this.hit.palette, ...this.dim() });
    return true;
  }

  /** While true, warnings are drawn above the effects that could hide them. */
  get covering(): boolean {
    return this.coverLeftMs > 0;
  }

  update(dtMs: number): void {
    this.coverLeftMs -= dtMs;
    if (this.glow && (this.glow.leftMs -= dtMs) <= 0) this.glow = null;
    this.queue = this.queue.filter((item) => {
      if ((item.leftMs -= dtMs) > 0) return true;
      item.run();
      return false;
    });
  }

  draw(paused: boolean): void {
    const { glow } = this;
    this.tint.setAlpha(glow && !paused ? (glow.alpha * glow.leftMs) / glow.ms : 0);
  }

  private dim(): { light?: number } {
    return this.settings().flash ? {} : { light: FEEL.skillShow.dimLight };
  }

  private play(layer: ShowLayer, at: Vec, radius: number, shieldMs: number): void {
    const { fx, follow, shield, reach, palette } = layer;
    const options = {
      ...this.dim(),
      ...(palette && { palette }),
      // In the effect's own pixels: a scaled-up one covers that many times as far.
      ...(reach !== undefined && { reach: (radius * reach) / (EFFECTS[fx].scale ?? 1) }),
    };
    this.fx.play(fx, at.x, at.y, 0, at.y, options, {
      ...(follow && { follow: at }),
      ...(shield === "during" && { life: shieldMs / 1000 }),
    });
  }
}
