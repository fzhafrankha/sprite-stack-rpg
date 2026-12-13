import type Phaser from "phaser";
import { WEATHER } from "../config/feel";
import { DEPTH } from "../render/depth";
import type { Settings } from "../types/shared";
import type { WeatherId } from "../types/status";

export interface Weather {
  /** stormMs: the battle clock, so the sandstorm's streaks can follow stormAt() with the push. */
  update(dtMs: number, stormMs?: number): void;
  destroy(): void;
}

/** Spreads the particles evenly without a random source. */
const spread = (i: number, step: number): number => (i * step) % 1;

/**
 * The biome's weather over a level, screen-fixed above the world. It reads the settings every frame, so the
 * flash and reducedMotion choices apply at once: reducedMotion leaves a few still specks, flash off stops
 * the ember flicker. All images are made once and moved; nothing is allocated per frame.
 */
export function createWeather(scene: Phaser.Scene, id: WeatherId | null, settings: () => Settings): Weather {
  if (!id) return { update: () => {}, destroy: () => {} };
  const kind = WEATHER.kinds[id];
  const { margin, gust } = WEATHER;
  const spanX = scene.scale.width + margin * 2;
  const spanY = scene.scale.height + margin * 2;
  const wrap = (v: number, span: number): number => ((((v + margin) % span) + span) % span) - margin;
  const speck = (frame: number): Phaser.GameObjects.Image =>
    scene.add
      .image(0, 0, "weather", frame)
      .setScrollFactor(0)
      .setDepth(DEPTH.OVERLAY - 1)
      .setAlpha(kind.alpha)
      .setVisible(false);

  const count = Math.min(kind.count, WEATHER.maxParticles);
  const specks = Array.from({ length: count }, (_, i) => ({
    image: speck(kind.frame),
    x: spread(i + 1, 0.618034) * spanX - margin,
    y: spread(i + 1, 0.754877) * spanY - margin,
    /** Its own pace and sway, 0..1. */
    own: spread(i + 1, 0.569840),
  }));
  const streaks = id === "snow" ? Array.from({ length: Math.min(gust.count, WEATHER.maxParticles - count) }, () => speck(gust.frame)) : [];
  let time = 0;

  const draw = (): void => {
    const { reducedMotion, flash } = settings();
    for (let i = 0; i < specks.length; i++) {
      const p = specks[i]!;
      const shown = !reducedMotion || i < WEATHER.reducedParticles;
      const sway = reducedMotion ? 0 : Math.sin((time / 1000 + p.own * 7) * 1.7) * kind.sway;
      p.image.setVisible(shown).setPosition(wrap(p.x + sway, spanX), p.y);
      // A gentle flicker, under 3 Hz.
      const flicker = kind.flicker && flash && !reducedMotion ? 0.7 + 0.3 * Math.sin((time / 1000 + p.own) * Math.PI * 4) : 1;
      p.image.setAlpha(kind.alpha * flicker);
    }
    // A gust crosses the screen at the end of every period. Looks only: nothing is pushed by it.
    const since = (time % gust.everyMs) - (gust.everyMs - gust.ms);
    for (let i = 0; i < streaks.length; i++) {
      const x = (since / 1000) * gust.vx + spread(i + 1, 0.618034) * spanX * 0.5 - margin;
      const on = !reducedMotion && since >= 0 && x <= spanX - margin;
      streaks[i]!.setVisible(on);
      if (on) streaks[i]!.setPosition(x, spread(i + 1, 0.754877) * spanY - margin);
    }
  };
  draw();

  return {
    update(dtMs: number): void {
      if (!settings().reducedMotion) {
        time += dtMs;
        for (const p of specks) {
          const pace = (0.7 + p.own * 0.6) * (dtMs / 1000);
          p.x = wrap(p.x + kind.vx * pace, spanX);
          p.y = wrap(p.y + kind.vy * pace, spanY);
        }
      }
      draw();
    },
    destroy(): void {
      for (const p of specks) p.image.destroy();
      for (const s of streaks) s.destroy();
    },
  };
}
