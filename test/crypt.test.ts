import type Phaser from "phaser";
import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { BOSSES, COMBAT } from "../src/config/enemies";
import { HANDS, STATUS } from "../src/config/status";
import { createDarkness, viewRadiusPx } from "../src/fx/darkness";
import { createHands } from "../src/fx/hands";
import { Battle, type BattleEvent, type Intent } from "../src/game/battle";
import { handsAt } from "../src/game/hands";
import { resolveHero } from "../src/game/loadout";
import { HeroStatus, type StatusEnv } from "../src/game/status";
import { DEPTH } from "../src/render/depth";
import { DEFAULT_SAVE } from "../src/save/save";
import type { Vec } from "../src/types/shared";
import { gridOf, PILLARS } from "./helpers/grid";

const DT = 16;
/** Feet in tile (1,1), inside every test zone, and in tile (6,1), outside it. */
const IN: Vec = { x: 24, y: 24 };
const OUT: Vec = { x: 104, y: 24 };
const CRYPT: StatusEnv = {
  ambient: "dark",
  relief: ["lantern"],
  storm: false,
  zones: [
    { kind: "lantern", x: 1, y: 1, w: 2, h: 2 },
    { kind: "grasp", x: 6, y: 1, w: 2, h: 2 },
  ],
};
const HANDS_ONLY: StatusEnv = { ambient: null, relief: [], storm: false, zones: [{ kind: "grasp", x: 1, y: 1, w: 2, h: 2 }] };

function run(status: HeroStatus, ms: number, at: Vec): { damage: number; speedMul: number } {
  let damage = 0;
  let speedMul = 1;
  for (let t = 0; t < ms; t += DT) {
    const step = status.step(Math.min(DT, ms - t), at);
    damage += step.damage;
    speedMul = step.speedMul;
  }
  return { damage, speedMul };
}

/** Steps until the hero standing at `at` is held; the clock then says when the grab began. */
function caughtAt(status: HeroStatus, at: Vec): number {
  for (let t = 0; t < 3 * HANDS.everyMs; t += DT) if (status.step(DT, at).speedMul === 0) return status.clockMs;
  throw new Error("never caught");
}

describe("darkness meter", () => {
  it("builds in the open and lifts in a lantern's light, with no damage and no slow", () => {
    const status = new HeroStatus(CRYPT);
    expect(status.darkness).toBe(0);
    const far: Vec = { x: 200, y: 200 };
    const out = run(status, 5000, far);
    expect(status.darkness).toBeCloseTo(STATUS.dark.buildPerSec * 5, 2);
    expect(out).toEqual({ damage: 0, speedMul: 1 });
    run(status, 60_000, far);
    expect(status.darkness).toBe(1);
    expect(status.views()).toEqual([{ id: "dark", label: "Darkness", level: 1 }]);
    run(status, 1000, IN);
    expect(status.darkness).toBeCloseTo(1 - STATUS.dark.liftPerSec, 2);
    status.clear();
    expect(status.darkness).toBe(0);
  });

  it("is not there outside the crypt", () => {
    const status = new HeroStatus({ ...CRYPT, ambient: "cold", relief: ["campfire"] });
    run(status, 5000, OUT);
    expect(status.darkness).toBe(0);
  });
});

describe("grasping hands on the hero", () => {
  it("hold a hero in the zone at the grab, only for rootMs, and then spare him for immuneMs", () => {
    const status = new HeroStatus(HANDS_ONLY);
    const caught = caughtAt(status, IN);
    expect(handsAt(caught, 0)).toBe("grab");
    expect(status.views().map((v) => v.id)).toEqual(["root"]);
    let held = DT;
    while (status.step(DT, IN).speedMul === 0) held += DT;
    expect(held).toBeGreaterThanOrEqual(HANDS.rootMs);
    expect(held).toBeLessThanOrEqual(HANDS.rootMs + DT);
    const again = caughtAt(status, IN);
    expect(again - caught).toBeGreaterThanOrEqual(HANDS.rootMs + HANDS.immuneMs);
  });

  it("never touch a hero outside the zone, and do no damage", () => {
    const status = new HeroStatus(HANDS_ONLY);
    expect(run(status, 3 * HANDS.everyMs, OUT)).toEqual({ damage: 0, speedMul: 1 });
    expect(run(status, 3 * HANDS.everyMs, IN).damage).toBe(0);
  });

  it("count zones the way their telegraph does: by their order among the grasp zones", () => {
    const status = new HeroStatus(CRYPT);
    // CRYPT's only grasp zone comes second in the list, and is zone 0 to the hands.
    expect(handsAt(caughtAt(status, OUT), 0)).toBe("grab");
  });

  it("let go when the battle clears", () => {
    const status = new HeroStatus(HANDS_ONLY);
    caughtAt(status, IN);
    status.clear();
    expect(status.step(DT, OUT).speedMul).toBe(1);
    expect(status.views()).toEqual([]);
  });
});

const level = gridOf(PILLARS);
const knight = resolveHero(DEFAULT_SAVE, BALANCE);
const idle: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const fight = (env: StatusEnv): Battle => new Battle(level, knight, BALANCE, 0, 1, env);
function play(battle: Battle, ms: number, intent = idle): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let t = 0; t < ms; t += DT) events.push(...battle.step(DT, intent));
  return events;
}

describe("a rooted hero", () => {
  /** A grasp zone under the start. */
  const env: StatusEnv = { ...HANDS_ONLY, zones: [{ kind: "grasp", x: 3, y: 7, w: 3, h: 3 }] };
  const walk: Intent = { ...idle, move: { x: 1, y: 0 } };
  const held = (): Battle => {
    const battle = fight(env);
    for (let t = 0; t < HANDS.everyMs && !battle.statusViews().some((v) => v.id === "root"); t += DT) battle.step(DT, idle);
    return battle;
  };

  it("cannot walk", () => {
    const battle = held();
    battle.step(DT, walk);
    expect([battle.hero.vx, battle.hero.vy]).toEqual([0, 0]);
  });

  it("breaks free with a dash, and stays free after it", () => {
    const battle = held();
    battle.step(DT, { ...walk, dash: true });
    expect(battle.hero.vx).toBeGreaterThan(0);
    expect(battle.statusViews().some((v) => v.id === "root")).toBe(false);
    play(battle, knight.dashMs + DT, walk);
    expect(battle.hero.vx).toBeCloseTo(knight.speed);
  });
});

describe("the corpse's poison puddle", () => {
  const corpse = BALANCE.enemies.bloatedCorpse;
  /** A corpse next to the hero, stepped until its slam has landed. */
  const slammed = (): Battle => {
    const battle = fight({ ambient: null, relief: [], storm: false, zones: [] });
    battle.god = true;
    battle.spawn("bloatedCorpse", { x: battle.hero.x + 18, y: battle.hero.y });
    for (let t = 0; t < 3000 && battle.puddles.length === 0; t += DT) battle.step(DT, idle);
    return battle;
  };

  it("is left where the slam lands, and goes after puddleMs", () => {
    const battle = slammed();
    expect(battle.puddles).toHaveLength(1);
    expect(battle.puddles[0]).toMatchObject({ radius: corpse.aoeRadius, leftMs: corpse.puddleMs });
    battle.killAll();
    play(battle, corpse.puddleMs + 200);
    expect(battle.puddles).toHaveLength(0);
  });

  it("poisons a hero who stands in it, and not one who has left", () => {
    const battle = slammed();
    battle.killAll();
    play(battle, DT);
    expect(battle.statusViews().map((v) => v.id)).toContain("poison");
    battle.status.clear();
    battle.hero.x += 3 * corpse.aoeRadius;
    play(battle, DT);
    expect(battle.statusViews()).toEqual([]);
  });

  it("is capped, and cleared with the fight", () => {
    const battle = slammed();
    for (let i = 0; i < 12; i++) battle.spawn("bloatedCorpse", { x: battle.hero.x + 18, y: battle.hero.y });
    let most = 0;
    for (let t = 0; t < 5000; t += DT) {
      battle.step(DT, idle);
      most = Math.max(most, battle.puddles.length);
    }
    expect(most).toBeLessThanOrEqual(COMBAT.maxPuddles);
    battle.finish();
    expect(battle.puddles).toHaveLength(0);
  });
});

describe("Bone Lich", () => {
  it("warns at least 600 ms in every phase, and calls skeletons", () => {
    const { phases, attacks } = BOSSES.boneLich;
    for (const phase of phases) for (const a of phase.attacks) expect(attacks[a]!.windupMs * phase.windupMul, a).toBeGreaterThanOrEqual(600);
    expect(attacks.summon!.kind).toBe("skeleton");
  });
});

/** Just enough of a game object for the crypt's effects. */
class Thing {
  visible = true;
  x = 0;
  y = 0;
  scale = 1;
  depth = 0;
  alpha = 1;
  frame = 0;
  made = "";
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setVisible(v: boolean): this {
    this.visible = v;
    return this;
  }
  setScale(s: number): this {
    this.scale = s;
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  setAlpha(a: number): this {
    this.alpha = a;
    return this;
  }
  setFrame(f: number): this {
    this.frame = f;
    return this;
  }
  fillStyle(): this {
    return this;
  }
  fillCircle(): this {
    return this;
  }
  setBlendMode(): this {
    return this;
  }
}

function stage(): { things: Thing[]; scene: Phaser.Scene } {
  const things: Thing[] = [];
  const make = (made: string, x = 0, y = 0, frame = 0): Thing => {
    const thing = Object.assign(new Thing(), { made, x, y, frame });
    things.push(thing);
    return thing;
  };
  const scene = {
    add: {
      image: (x: number, y: number, key: string, frame?: number): Thing => make(key, x, y, frame),
      graphics: (): Thing => make("graphics"),
    },
  };
  return { things, scene: scene as unknown as Phaser.Scene };
}

describe("darkness overlay", () => {
  it("shrinks the clear view from maxRadiusPx to minRadiusPx, which stays at 112 or more", () => {
    expect(viewRadiusPx(0)).toBe(STATUS.dark.maxRadiusPx);
    expect(viewRadiusPx(1)).toBe(STATUS.dark.minRadiusPx);
    expect(viewRadiusPx(1)).toBeGreaterThanOrEqual(112);
  });

  it("is one image on the hero, under the telegraphs, hidden without darkness", () => {
    const { things, scene } = stage();
    const dark = createDarkness(scene, CRYPT.zones);
    const images = things.filter((t) => t.made === "darkness");
    expect(images).toHaveLength(1);
    const [image] = images as [Thing];
    expect(image.visible).toBe(false);
    expect(image.depth).toBe(DEPTH.DARK);
    dark.update({ x: 50, y: 60 }, 1);
    expect([image.visible, image.x, image.y, image.scale]).toEqual([true, 50, 60, STATUS.dark.minRadiusPx / 40]);
    dark.update({ x: 50, y: 60 }, 0);
    expect(image.visible).toBe(false);
    expect(things.length).toBe(2);
  });
});

describe("hands pictures", () => {
  const shown = (things: Thing[]): Thing[] => things.filter((t) => t.visible);

  it("show the warning, then the reach, then the grip on the held hero, all above the darkness", () => {
    const { things, scene } = stage();
    const hands = createHands(scene, HANDS_ONLY.zones);
    // Four tiles and the grip that follows the hero.
    expect(things).toHaveLength(5);
    expect(things.every((t) => t.made === "hands" && t.depth === DEPTH.TELEGRAPH)).toBe(true);
    const at = (ms: number, rooted = false): number[] => {
      hands.update(ms, IN, rooted, true);
      return shown(things).map((t) => t.frame);
    };
    const warn = HANDS.everyMs - HANDS.grabMs - HANDS.warnMs;
    expect(at(100)).toEqual([]);
    expect(at(warn + 100)).toEqual([0, 0, 0, 0]);
    expect(at(HANDS.everyMs - 100)).toEqual([1, 1, 1, 1]);
    expect(at(100, true)).toEqual([2]);
    hands.update(warn + 100, IN, true, false);
    expect(shown(things)).toEqual([]);
  });
});
