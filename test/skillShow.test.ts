import type Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { FEEL } from "../src/config/feel";
import { SKILLS } from "../src/config/shop";
import { EFFECTS, placeFx, type FxName } from "../src/fx/FxManager";
import { showLayers, SkillShow, skillWeight } from "../src/fx/skillShow";
import { DEPTH } from "../src/render/depth";
import { DEFAULT_SAVE } from "../src/save/save";
import type { Settings, SkillId } from "../src/types/shared";

const skills = Object.keys(SKILLS) as SkillId[];
const tiers = [0, 1, 2, 3];
const on = DEFAULT_SAVE.settings;
const calm: Settings = { ...on, reducedMotion: true };
const noFlash: Settings = { ...on, flash: false };

describe("skillWeight", () => {
  it("grows with the skill tier", () => {
    for (const tier of [1, 2, 3]) {
      const [a, b] = [skillWeight(tier - 1, on), skillWeight(tier, on)];
      expect(b.shake!.intensity).toBeGreaterThan(a.shake!.intensity);
      expect(b.tint!.alpha).toBeGreaterThan(a.tint!.alpha);
    }
  });

  it("respects the shake and flash settings, and is calmer with reduced motion", () => {
    expect(skillWeight(3, { ...on, shake: false }).shake).toBeNull();
    expect(skillWeight(3, noFlash).tint).toBeNull();
    expect(skillWeight(3, calm).shake!.intensity).toBeLessThan(skillWeight(3, on).shake!.intensity);
    expect(skillWeight(3, calm).tint!.alpha).toBeLessThan(skillWeight(3, on).tint!.alpha);
  });
});

describe("showLayers", () => {
  it.each(skills)("makes %s grander at the top tier, with never two large effects", (skill) => {
    expect(showLayers(skill, 3, on).length).toBeGreaterThan(showLayers(skill, 0, on).length);
    for (const tier of tiers) expect(showLayers(skill, tier, on).filter((layer) => EFFECTS[layer.fx].large).length).toBeLessThanOrEqual(1);
  });

  it.each(skills)("never gives %s two frames over 128x128 to hold, the sword's own trail included", (skill) => {
    const big = (name: FxName, aim: number): boolean => {
      const { w, h } = placeFx(name, aim);
      return Boolean(EFFECTS[name].large) || w * h > 128 * 128;
    };
    for (const tier of tiers) {
      const names = showLayers(skill, tier, on).map((layer) => layer.fx);
      // The spin's trail is played by the unit renderer, level or mirrored.
      for (const aim of [0, Math.PI]) {
        const played = skill === "spinSlash" ? [...names, "spin" as const] : names;
        expect(played.filter((name) => big(name, aim)).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("drops the extras with reduced motion and the strobing ones with flashes off", () => {
    for (const skill of skills) {
      expect(showLayers(skill, 3, calm).some((layer) => layer.extra)).toBe(false);
      expect(showLayers(skill, 3, noFlash).some((layer) => layer.flashy)).toBe(false);
      expect(showLayers(skill, 3, calm).length).toBeGreaterThan(0);
    }
  });
});

interface Played {
  name: FxName;
  x: number;
  y: number;
  life?: number;
  light?: number;
}

function stage(settings: Settings = on): { show: SkillShow; played: Played[]; shakes: number[]; alphas: number[]; depths: number[] } {
  const played: Played[] = [];
  const shakes: number[] = [];
  const alphas: number[] = [];
  const depths: number[] = [];
  const tint: unknown = new Proxy({}, {
    get: (_t, name) => (value: number) => {
      if (name === "setAlpha") alphas.push(value);
      if (name === "setDepth") depths.push(value);
      return tint;
    },
  });
  const scene = {
    scale: { width: 480, height: 270 },
    cameras: { main: { shake: (ms: number) => shakes.push(ms) } },
    add: { rectangle: () => tint },
  } as unknown as Phaser.Scene;
  const fx = {
    play: (name: FxName, x: number, y: number, _angle?: number, _depth?: number, options?: { light?: number }, extra?: { life?: number }) => {
      played.push({ name, x, y, ...(extra?.life !== undefined && { life: extra.life }), ...(options?.light !== undefined && { light: options.light }) });
      return (): void => {};
    },
  };
  return { show: new SkillShow(scene, fx, () => settings), played, shakes, alphas, depths };
}

const hero = { x: 100, y: 100 };
const names = (played: Played[]): FxName[] => played.map((p) => p.name);

describe("SkillShow", () => {
  it("plays the wind-up at the cast and the main effect after its delay", () => {
    const { show, played } = stage();
    show.cast("fireRing", 0, hero, [], 60, 0);
    expect(names(played)).toEqual(["charge"]);
    show.update(100);
    expect(names(played)).toContain("inferno");
  });

  it("strikes the first target of the chain", () => {
    const { show, played } = stage();
    show.cast("chainLightning", 0, hero, [{ x: 150, y: 90 }, { x: 180, y: 90 }], 80, 0);
    show.update(200);
    expect(played.find((p) => p.name === "clap")).toMatchObject({ x: 150, y: 90 });
  });

  it("holds the bubble for as long as the shield blocks, and bursts as it ends", () => {
    const { show, played } = stage();
    show.cast("holyShield", 3, hero, [], 40, 1800);
    show.update(1000);
    expect(played.find((p) => p.name === "bubble")!.life).toBeCloseTo(1.8);
    const before = names(played).filter((n) => n === "feathers").length;
    show.update(800);
    expect(names(played).filter((n) => n === "feathers").length).toBe(before + 1);
  });

  it("caps the hit effects of one cast, more at a higher tier", () => {
    for (const tier of [0, 3]) {
      const { show, played } = stage();
      show.cast("frostNova", tier, hero, [], 60, 0);
      const landed = Array.from({ length: 10 }, () => show.impact(hero)).filter(Boolean).length;
      expect(landed).toBe(FEEL.skillShow.impacts[tier]);
      expect(names(played).filter((n) => n === "crit").length).toBe(landed);
    }
  });

  it("shakes and tints below the darkness, only as the settings allow", () => {
    const full = stage();
    full.show.cast("frostNova", 2, hero, [], 60, 0);
    full.show.draw(false);
    expect(full.shakes).toHaveLength(1);
    expect(full.alphas.at(-1)).toBeGreaterThan(0);
    expect(full.depths[0]).toBeLessThan(DEPTH.DARK);
    full.show.draw(true);
    expect(full.alphas.at(-1)).toBe(0);

    const quiet = stage({ ...on, shake: false, flash: false });
    quiet.show.cast("frostNova", 2, hero, [], 60, 0);
    quiet.show.draw(false);
    expect(quiet.shakes).toHaveLength(0);
    expect(quiet.alphas.at(-1)).toBe(0);
  });

  it("dims every picture's own glow with flashes off", () => {
    const { show, played } = stage(noFlash);
    show.cast("frostNova", 0, hero, [], 60, 0);
    show.impact(hero);
    expect(played.map((p) => p.light! > 0 && p.light! < 0.5)).toEqual([true, true]);
  });

  it("keeps the telegraphs covered for as long as a shield's bubble lasts", () => {
    const { show } = stage();
    show.cast("holyShield", 3, hero, [], 40, 1800);
    show.update(1700);
    expect(show.covering).toBe(true);
    show.update(100);
    expect(show.covering).toBe(false);
  });

  it("covers telegraphs for a while after a cast, and its tint fades out", () => {
    const { show, alphas } = stage();
    expect(show.covering).toBe(false);
    show.cast("spinSlash", 0, hero, [], 48, 0);
    expect(show.covering).toBe(true);
    show.update(FEEL.skillShow.coverMs);
    show.draw(false);
    expect(show.covering).toBe(false);
    expect(alphas.at(-1)).toBe(0);
  });
});
