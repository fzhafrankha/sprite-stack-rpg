import type Phaser from "phaser";
import { WEATHER } from "../config/feel";
import { STORM } from "../config/status";
import { stormAt } from "../game/storm";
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

/** How one kind of particle moves and shines. */
interface Drift {
  vx: number;
  vy: number;
  sway: number;
  alpha: number;
  flicker: boolean;
}

interface Speck {
  image: Phaser.GameObjects.Image;
  look: Drift;
  /** How far off the screen it may go before it wraps. */
  pad: number;
  x: number;
  y: number;
  /** Its own pace and sway, 0..1. */
  own: number;
}

/**
 * The biome's weather over a level, screen-fixed above the world. It reads the settings every frame, so the
 * flash and reducedMotion choices apply at once: reducedMotion leaves a few still specks (and still storm
 * warning marks), flash off stops the ember and wisp flicker. All images are made once and moved. The crypt's
 * mist and wisps stay under its darkness.
 */
export function createWeather(scene: Phaser.Scene, id: WeatherId | null, settings: () => Settings): Weather {
  if (!id) return { update: () => {}, destroy: () => {} };
  const kind = WEATHER.kinds[id];
  const { margin, gust, storm } = WEATHER;
  const sandstorm = id === "sandstorm";
  const spanX = scene.scale.width + margin * 2;
  const spanY = scene.scale.height + margin * 2;
  /** Keeps a coordinate on the screen; pad: how far off it a particle may go, for one wider than the margin. */
  const wrap = (v: number, span: number, pad: number = margin): number => {
    const full = span + 2 * (pad - margin);
    return ((((v + pad) % full) + full) % full) - pad;
  };
  const misty = id === "mist";
  const speck = (frame: number, key = "weather"): Phaser.GameObjects.Image =>
    scene.add
      .image(0, 0, key, frame)
      .setScrollFactor(0)
      .setDepth(misty ? DEPTH.DARK - 1 : DEPTH.OVERLAY - 1)
      .setAlpha(kind.alpha)
      .setVisible(false);

  /** `count` particles that drift alike. */
  const drift = (count: number, look: Drift, pad: number, make: () => Phaser.GameObjects.Image): Speck[] =>
    Array.from({ length: count }, (_, i) => ({
      image: make(),
      look,
      pad,
      x: spread(i + 1, 0.618034) * spanX - margin,
      y: spread(i + 1, 0.754877) * spanY - margin,
      own: spread(i + 1, 0.569840),
    }));
  const { mist } = WEATHER;
  const patches = misty ? drift(mist.count, { ...mist, flicker: false }, mist.margin, () => speck(0, "mist").setScale(mist.scale).setAlpha(mist.alpha)) : [];
  const specks = [...patches, ...drift(Math.min(kind.count, WEATHER.maxParticles - patches.length), kind, margin, () => speck(kind.frame, misty ? "wisp" : "weather"))];

  const streaks = id === "snow" || sandstorm ? Array.from({ length: Math.min(gust.count, WEATHER.maxParticles - specks.length) }, () => speck(gust.frame)) : [];
  const marks = sandstorm ? storm.markY.map(() => speck(storm.markFrame).setScale(storm.markScale).setAlpha(1)) : [];
  const haze = sandstorm
    ? scene.add
        .rectangle(0, 0, scene.scale.width, scene.scale.height, storm.haze, storm.hazeAlpha)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(DEPTH.OVERLAY - 2)
    : null;
  if (sandstorm) for (const s of streaks) s.setTint(storm.streakTint);
  let time = 0;
  /** What stormAt() is read with: the battle clock when the level passes it. */
  let clock = 0;

  /** Warning marks from the warning to the end of the blow, streaks only while it blows, all from stormAt() like the push. */
  const drawStorm = (reducedMotion: boolean): void => {
    const { phase, dir } = stormAt(clock);
    for (let i = 0; i < marks.length; i++) {
      const x = dir > 0 ? storm.markInset : scene.scale.width - storm.markInset;
      marks[i]!.setVisible(phase !== "calm").setFlipX(dir < 0).setPosition(x, scene.scale.height * storm.markY[i]!);
    }
    const since = (clock % STORM.everyMs) - (STORM.everyMs - STORM.blowMs);
    for (let i = 0; i < streaks.length; i++) {
      const x = wrap(spread(i + 1, 0.618034) * spanX + (dir * since * storm.streakVx) / 1000, spanX);
      streaks[i]!.setVisible(!reducedMotion && phase === "blow").setPosition(x, spread(i + 1, 0.754877) * spanY - margin);
    }
  };

  const draw = (): void => {
    const { reducedMotion, flash } = settings();
    // The few left with reducedMotion are shared by patches and wisps.
    const half = WEATHER.reducedParticles / 2;
    for (let i = 0; i < specks.length; i++) {
      const p = specks[i]!;
      const few = patches.length ? i < half || (i >= patches.length && i < patches.length + half) : i < WEATHER.reducedParticles;
      const sway = reducedMotion ? 0 : Math.sin((time / 1000 + p.own * 7) * 1.7) * p.look.sway;
      p.image.setVisible(!reducedMotion || few).setPosition(wrap(p.x + sway, spanX, p.pad), p.y);
      // A gentle flicker, under 3 Hz.
      const flicker = p.look.flicker && flash && !reducedMotion ? 0.7 + 0.3 * Math.sin((time / 1000 + p.own) * Math.PI * 4) : 1;
      p.image.setAlpha(p.look.alpha * flicker);
    }
    if (sandstorm) return drawStorm(reducedMotion);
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
    update(dtMs: number, stormMs?: number): void {
      const still = settings().reducedMotion;
      if (!still) time += dtMs;
      clock = stormMs ?? time;
      if (!still) {
        // Sand drifts the way the next gust comes from, and races while it blows.
        const gustNow = sandstorm ? stormAt(clock) : null;
        for (const p of specks) {
          const vx = gustNow ? gustNow.dir * (gustNow.phase === "blow" ? storm.grainVx : kind.vx) : p.look.vx;
          const pace = (0.7 + p.own * 0.6) * (dtMs / 1000);
          p.x = wrap(p.x + vx * pace, spanX, p.pad);
          p.y = wrap(p.y + p.look.vy * pace, spanY, p.pad);
        }
      }
      draw();
    },
    destroy(): void {
      for (const p of specks) p.image.destroy();
      for (const s of [...streaks, ...marks]) s.destroy();
      haze?.destroy();
    },
  };
}
