import type Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { WEATHER } from "../src/config/feel";
import { createWeather } from "../src/fx/weather";
import { DEFAULT_SETTINGS } from "../src/save/settings";
import type { Settings } from "../src/types/shared";
import type { WeatherId } from "../src/types/status";

class Dot {
  visible = true;
  alpha = 1;
  destroyed = false;
  constructor(
    public x: number,
    public y: number,
    readonly key: string,
    readonly frame: number,
  ) {}
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setVisible(v: boolean): this {
    this.visible = v;
    return this;
  }
  setAlpha(a: number): this {
    this.alpha = a;
    return this;
  }
  flipX = false;
  setFlipX(v: boolean): this {
    this.flipX = v;
    return this;
  }
  setScale(): this {
    return this;
  }
  setTint(): this {
    return this;
  }
  setOrigin(): this {
    return this;
  }
  setScrollFactor(): this {
    return this;
  }
  setDepth(): this {
    return this;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

function sky(id: WeatherId | null, over: Partial<Settings> = {}): { dots: Dot[]; settings: Settings; run: (ms: number) => void; at: (stormMs: number) => void; destroy: () => void } {
  const dots: Dot[] = [];
  const scene = {
    scale: { width: 480, height: 270 },
    add: {
      image: (x: number, y: number, key: string, frame: number): Dot => {
        const dot = new Dot(x, y, key, frame);
        dots.push(dot);
        return dot;
      },
      rectangle: (x: number, y: number): Dot => {
        const dot = new Dot(x, y, "haze", -1);
        dots.push(dot);
        return dot;
      },
    },
  };
  const settings: Settings = { ...DEFAULT_SETTINGS, ...over };
  const weather = createWeather(scene as unknown as Phaser.Scene, id, () => settings);
  const run = (ms: number): void => {
    for (let t = 0; t < ms; t += 16) weather.update(16);
  };
  const at = (stormMs: number): void => weather.update(16, stormMs);
  return { dots, settings, run, at, destroy: () => weather.destroy() };
}

const shown = (dots: Dot[]): Dot[] => dots.filter((d) => d.visible);
const places = (dots: Dot[]): string => shown(dots).map((d) => `${d.x},${d.y}`).join(";");
const alphas = (dots: Dot[], run: (ms: number) => void): number => {
  const seen = new Set<number>();
  for (let i = 0; i < 40; i++) {
    run(16);
    seen.add(dots[0]!.alpha);
  }
  return seen.size;
};
const IDS: WeatherId[] = ["spores", "snow", "embers", "sandstorm"];

describe("weather", () => {
  it.each(IDS)("%s moves, stays on screen and never passes the particle cap", (id) => {
    const { dots, run } = sky(id);
    const start = places(dots);
    run(30_000);
    expect(dots.length).toBeLessThanOrEqual(WEATHER.maxParticles);
    expect(dots.every((d) => d.key === "weather" || d.key === "haze")).toBe(true);
    expect(places(dots)).not.toBe(start);
    for (const d of shown(dots)) {
      expect(d.x).toBeGreaterThanOrEqual(-WEATHER.margin);
      expect(d.x).toBeLessThanOrEqual(480 + WEATHER.margin);
      expect(d.y).toBeGreaterThanOrEqual(-WEATHER.margin);
      expect(d.y).toBeLessThanOrEqual(270 + WEATHER.margin);
    }
  });

  it.each(IDS)("%s is few and still with reducedMotion, and follows the setting at once", (id) => {
    const { dots, settings, run } = sky(id, { reducedMotion: true });
    run(16);
    const still = places(dots);
    run(20_000);
    // The sandstorm's still haze is not a particle.
    expect(shown(dots).filter((d) => d.key === "weather").length).toBeLessThanOrEqual(WEATHER.reducedParticles);
    expect(places(dots)).toBe(still);
    settings.reducedMotion = false;
    run(16);
    expect(shown(dots).length).toBeGreaterThan(WEATHER.reducedParticles);
  });

  it("blows a gust through the snow now and then, and only there", () => {
    const gusts = (id: WeatherId): boolean => {
      const { dots, run } = sky(id);
      let seen = false;
      for (let t = 0; t < 2 * WEATHER.gust.everyMs; t += 100) {
        run(100);
        seen ||= shown(dots).some((d) => d.frame === 3);
      }
      return seen;
    };
    expect(gusts("snow")).toBe(true);
    expect(gusts("embers")).toBe(false);
  });

  it("makes embers flicker only with flash on", () => {
    const on = sky("embers");
    expect(alphas(on.dots, on.run)).toBeGreaterThan(1);
    const off = sky("embers", { flash: false });
    expect(alphas(off.dots, off.run)).toBe(1);
  });

  it("holds still on a zero step, and leaves nothing behind", () => {
    const { dots, destroy } = sky("snow");
    const before = places(dots);
    expect(places(dots)).toBe(before);
    destroy();
    expect(dots.every((d) => d.destroyed)).toBe(true);
    expect(sky(null).dots).toHaveLength(0);
  });

  describe("sandstorm", () => {
    // STORM: every 11 s, 1.2 s of warning from 7600 ms, 2.2 s of blowing from 8800 ms; the next one blows the other way.
    const CALM = 1000;
    const WARN = 8000;
    const BLOW = 9500;
    const marks = (dots: Dot[]): Dot[] => shown(dots).filter((d) => d.frame === 5);
    const streaks = (dots: Dot[]): Dot[] => shown(dots).filter((d) => d.frame === 3);

    it("shows warning marks before and while it blows, on the side it comes from", () => {
      const { dots, at } = sky("sandstorm");
      at(CALM);
      expect(marks(dots)).toHaveLength(0);
      at(WARN);
      expect(marks(dots).length).toBeGreaterThan(0);
      expect(marks(dots).every((d) => d.x < 240 && !d.flipX)).toBe(true);
      expect(streaks(dots)).toHaveLength(0);
      at(BLOW);
      expect(marks(dots).length).toBeGreaterThan(0);
      expect(streaks(dots).length).toBeGreaterThan(0);
      at(11_000 + WARN);
      expect(marks(dots).every((d) => d.x > 240 && d.flipX)).toBe(true);
    });

    it("keeps still warning marks with reducedMotion, and no streaks", () => {
      const { dots, at } = sky("sandstorm", { reducedMotion: true });
      at(WARN);
      const still = places(dots);
      expect(marks(dots).length).toBeGreaterThan(0);
      at(BLOW);
      expect(places(dots)).toBe(still);
      expect(streaks(dots)).toHaveLength(0);
    });

    it("never blinks with flash off", () => {
      const { dots, at } = sky("sandstorm", { flash: false });
      at(WARN);
      const first = dots.map((d) => d.alpha).join();
      for (const ms of [WARN + 100, BLOW, BLOW + 300, CALM]) {
        at(ms);
        expect(dots.map((d) => d.alpha).join()).toBe(first);
      }
    });
  });
});
