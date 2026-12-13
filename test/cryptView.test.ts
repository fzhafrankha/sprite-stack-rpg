import type Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { BALANCE } from "../src/config/balance";
import { Battle, type Intent } from "../src/game/battle";
import { parseLevel } from "../src/game/levelMap";
import { resolveHero } from "../src/game/loadout";
import type { StatusEnv } from "../src/game/status";
import { LEVELS } from "../src/data/levels";
import { DEPTH } from "../src/render/depth";
import { UnitRenderer } from "../src/render/units";
import { DEFAULT_SAVE } from "../src/save/save";
import type { App } from "../src/types/app";
import { gridOf, PILLARS } from "./helpers/grid";

vi.mock("phaser", () => ({ default: { TintModes: { MULTIPLY: 0, FILL: 1 } } }));
vi.mock("../src/fx/FxManager", () => ({
  EFFECTS: new Proxy({}, { get: () => ({}) }),
  FxManager: class {
    play(): void {}
    update(): void {}
  },
}));
vi.mock("../src/fx/skillFx", () => ({
  SkillFx: class {
    frostNova(): void {}
    update(): void {}
    draw(): void {}
  },
}));
vi.mock("../src/fx/hitFeedback", () => ({
  DamageNumbers: class {
    show(): void {}
    update(): void {}
  },
  drawBar: (): void => {},
  warnLit: (): boolean => true,
  OVERLAY_DEPTH: 20_000,
}));

/** A game object that takes any call, remembering its depth and the calls made on it. */
interface Thing {
  made: string;
  depth: number;
  calls: string[];
  visible: boolean;
  tintMode: number;
}

function stage(): { things: Thing[]; scene: Phaser.Scene } {
  const things: Thing[] = [];
  const make = (made: string): Thing => {
    const thing: Thing = { made, depth: 0, calls: [], visible: true, tintMode: 0 };
    const proxy: Thing = new Proxy(thing, {
      get(target, name: string) {
        if (name in target) return target[name as keyof Thing];
        return (...args: unknown[]): Thing => {
          target.calls.push(name);
          if (name === "setDepth") target.depth = args[0] as number;
          if (name === "setVisible") target.visible = args[0] as boolean;
          if (name === "setTintMode") target.tintMode = args[0] as number;
          return proxy;
        };
      },
    });
    things.push(proxy);
    return proxy;
  };
  const scene = {
    scale: { width: 480, height: 270 },
    events: { once: (): void => {} },
    cameras: { main: { shake: (): void => {} } },
    add: {
      image: (_x: number, _y: number, key: string): Thing => make(key),
      graphics: (): Thing => make("graphics"),
      rectangle: (): Thing => make("rectangle"),
      ellipse: (): Thing => make("ellipse"),
    },
  };
  return { things, scene: scene as unknown as Phaser.Scene };
}

const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };

/** An archer and a corpse beside the hero, run until a shot flies, a windup shows and a puddle lies. */
function watch(ambient: StatusEnv["ambient"]): { things: Thing[]; ringed: boolean; shotDepths: number[] } {
  const battle = new Battle(gridOf(PILLARS), resolveHero(DEFAULT_SAVE, BALANCE), BALANCE, 0, 1, { ambient, relief: [], storm: false, zones: [] });
  battle.god = true;
  const { things, scene } = stage();
  const app = { hud: { boss: (): void => {} }, sfx: { play: (): void => {} }, save: DEFAULT_SAVE } as unknown as App;
  const units = new UnitRenderer(scene, app, battle, parseLevel(LEVELS[0]!));
  // In the dark the outlines and rings have their own layer, made right after the fills.
  const [, fills, lines = fills] = things.filter((t) => t.made === "graphics") as [Thing, Thing, Thing?];
  battle.spawn("boneArcher", { x: battle.hero.x + 60, y: battle.hero.y });
  battle.spawn("bloatedCorpse", { x: battle.hero.x - 18, y: battle.hero.y });
  const shotDepths: number[] = [];
  let ringed = false;
  for (let t = 0; t < 4000; t += 16) {
    for (const e of battle.step(16, idle)) if (e.type === "spawn") units.apply(e);
    lines.calls.length = 0;
    units.draw();
    ringed ||= lines.calls.includes("strokeEllipse");
    if (battle.projectiles.length > 0) shotDepths.push(things.filter((x) => x.made === "boneArrow-stack").at(-1)!.depth);
  }
  return { things, ringed, shotDepths };
}

describe("telegraphs in the crypt's dark", () => {
  it("draws outlines, windup rings and shots above the darkness", () => {
    const { things, ringed, shotDepths } = watch("dark");
    const [, , lines] = things.filter((t) => t.made === "graphics");
    expect(lines!.depth).toBe(DEPTH.TELEGRAPH);
    expect(ringed).toBe(true);
    expect(shotDepths.length).toBeGreaterThan(0);
    expect(shotDepths.every((d) => d === DEPTH.TELEGRAPH)).toBe(true);
  });

  it("keeps the fills and puddles on the ground, so they never paint over a unit", () => {
    const { things } = watch("dark");
    const [, fills] = things.filter((t) => t.made === "graphics");
    expect(fills!.depth).toBeLessThan(0);
    expect(things.find((t) => t.made === "puddle")!.depth).toBeLessThan(0);
  });

  it("changes nothing where it is not dark", () => {
    const { things, ringed, shotDepths } = watch(null);
    expect(things.filter((t) => t.made === "graphics")[1]!.depth).toBeLessThan(0);
    expect(ringed).toBe(false);
    expect(shotDepths.every((d) => d < DEPTH.CANOPY)).toBe(true);
  });
});

describe("a large boss winding up", () => {
  it.each(["boneLich", "goblinKing", "frostGiant", "sandTyrant", "monsterLord"] as const)("%s turns red without becoming a solid shape, and wears a ring", (kind) => {
    const battle = new Battle(gridOf(PILLARS), resolveHero(DEFAULT_SAVE, BALANCE), BALANCE, 0, 1);
    battle.god = true;
    const { things, scene } = stage();
    const app = { hud: { boss: (): void => {} }, sfx: { play: (): void => {} }, save: DEFAULT_SAVE } as unknown as App;
    const units = new UnitRenderer(scene, app, battle, parseLevel(LEVELS[0]!));
    battle.spawn(kind, { x: battle.hero.x - 20, y: battle.hero.y });
    const [, warnings] = things.filter((t) => t.made === "graphics");
    const modes = new Set<number>();
    let ringed = false;
    for (let t = 0; t < 6000; t += 16) {
      for (const e of battle.step(16, idle)) if (e.type === "spawn") units.apply(e);
      warnings!.calls.length = 0;
      units.draw();
      ringed ||= warnings!.calls.includes("strokeEllipse");
      const image = things.find((x) => x.made === `${BALANCE.enemies[kind].model}-stack`);
      if (battle.enemies[0]?.brain.phase === "windup") modes.add(image!.tintMode);
    }
    expect([...modes]).toEqual([0]);
    expect(ringed).toBe(true);
  });
});

describe("telegraphs under a skill effect", () => {
  it("moves the rings of every winding enemy above it, in daylight too", () => {
    const battle = new Battle(gridOf(PILLARS), resolveHero(DEFAULT_SAVE, BALANCE), BALANCE, 0, 1);
    battle.god = true;
    const { things, scene } = stage();
    const app = { hud: { boss: (): void => {} }, sfx: { play: (): void => {} }, save: DEFAULT_SAVE } as unknown as App;
    const units = new UnitRenderer(scene, app, battle, parseLevel(LEVELS[0]!));
    const above = things.find((t) => t.made === "graphics" && t.depth === DEPTH.TELEGRAPH)!;
    battle.spawn("boneArcher", { x: battle.hero.x + 60, y: battle.hero.y });
    const ground = things.find((t) => t.made === "graphics" && t.depth === DEPTH.SHADOW - 0.1)!;
    units.draw();
    expect(ground.calls).not.toContain("fillEllipse");
    let ringed = false;
    for (let t = 0; t < 4000; t += 16) {
      for (const e of battle.step(16, idle)) if (e.type === "spawn") units.apply(e);
      units.apply({ type: "skill", skill: "frostNova", aim: 0 });
      above.calls.length = 0;
      units.draw();
      ringed ||= above.calls.includes("strokeEllipse");
    }
    expect(ringed).toBe(true);
    // A dark backing behind the hero, so a pale one does not melt into a bright effect.
    expect(ground.calls).toContain("fillEllipse");
  });
});
