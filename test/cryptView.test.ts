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
  FxManager: class {
    play(): void {}
    update(): void {}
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
}

function stage(): { things: Thing[]; scene: Phaser.Scene } {
  const things: Thing[] = [];
  const make = (made: string): Thing => {
    const thing: Thing = { made, depth: 0, calls: [], visible: true };
    const proxy: Thing = new Proxy(thing, {
      get(target, name: string) {
        if (name in target) return target[name as keyof Thing];
        return (...args: unknown[]): Thing => {
          target.calls.push(name);
          if (name === "setDepth") target.depth = args[0] as number;
          if (name === "setVisible") target.visible = args[0] as boolean;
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
  const warnings = things.filter((t) => t.made === "graphics")[1]!;
  battle.spawn("boneArcher", { x: battle.hero.x + 60, y: battle.hero.y });
  battle.spawn("bloatedCorpse", { x: battle.hero.x - 18, y: battle.hero.y });
  const shotDepths: number[] = [];
  let ringed = false;
  for (let t = 0; t < 4000; t += 16) {
    for (const e of battle.step(16, idle)) if (e.type === "spawn") units.apply(e);
    warnings.calls.length = 0;
    units.draw();
    ringed ||= warnings.calls.includes("strokeEllipse");
    if (battle.projectiles.length > 0) shotDepths.push(things.filter((x) => x.made === "boneArrow-stack").at(-1)!.depth);
  }
  return { things, ringed, shotDepths };
}

describe("telegraphs in the crypt's dark", () => {
  it("draws warned areas, windup rings, shots and puddles above the darkness", () => {
    const { things, ringed, shotDepths } = watch("dark");
    expect(things.filter((t) => t.made === "graphics")[1]!.depth).toBe(DEPTH.TELEGRAPH);
    expect(ringed).toBe(true);
    expect(shotDepths.length).toBeGreaterThan(0);
    expect(shotDepths.every((d) => d === DEPTH.TELEGRAPH)).toBe(true);
    const puddle = things.find((t) => t.made === "puddle")!;
    expect(puddle.depth).toBeGreaterThan(DEPTH.DARK);
  });

  it("changes nothing where it is not dark", () => {
    const { things, ringed, shotDepths } = watch(null);
    expect(things.filter((t) => t.made === "graphics")[1]!.depth).toBeLessThan(0);
    expect(ringed).toBe(false);
    expect(shotDepths.every((d) => d < DEPTH.CANOPY)).toBe(true);
  });
});
