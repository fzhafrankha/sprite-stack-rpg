import { describe, expect, it } from "vitest";
import { BIOMES } from "../src/data/levels";
import { actorAt, curtainAt, CUTSCENE, CUTSCENES, depthOf, type CutActor } from "../src/data/cutscenes";

const SCENERY = ["treeOak", "treePine", "totem", "wall", "pillar", "torch", "treeSnow", "treeBare", "cairn", "iceBoulder", "campfire", "brazier"];

/** Every depth the actor is drawn at over the scene. */
const depths = (actor: CutActor): number[] =>
  actor.keys.map((key) => depthOf(actor, actorAt(actor, key.t)!));

describe("cutscene staging", () => {
  it("never draws scenery over the people it frames", () => {
    for (const def of Object.values(CUTSCENES)) {
      const scenery = def.actors.filter((a) => SCENERY.includes(a.model));
      const people = def.actors.filter((a) => !SCENERY.includes(a.model));
      const front = Math.max(...scenery.flatMap(depths));
      const back = Math.min(...people.flatMap(depths));
      expect(front, def.id).toBeLessThan(back);
    }
  });

  it("keeps scenery standing on the ground strip", () => {
    for (const def of Object.values(CUTSCENES)) {
      for (const actor of def.actors) expect(actor.keys[0]!.y, `${def.id} ${actor.model}`).toBeGreaterThan(CUTSCENE.groundY);
    }
  });

  it("draws the bars of the open cage over the caged prisoner, so she reads as inside it", () => {
    for (const def of Object.values(CUTSCENES)) {
      const cage = def.actors.find((a) => a.model === "cage");
      if (!cage) continue;
      const her = def.actors.find((a) => a.model === "beloved")!;
      // Ties draw in list order.
      const over = depths(her)[0]! - depths(cage)[0]! || def.actors.indexOf(her) - def.actors.indexOf(cage);
      expect(over, def.id).toBeLessThan(0);
    }
  });
});

describe.each(Object.values(CUTSCENES).filter((d) => d.gorge))("$id gorge", (def) => {
  const { gorge } = def;

  it("is spanned by planks from lip to lip", () => {
    expect(gorge).toBeDefined();
    const xs = gorge!.planks.map((p) => p.keys[0]!.x);
    expect(xs).toEqual(xs.map((_, i) => gorge!.x + CUTSCENE.plankPx * (i + 0.5)));
    expect(xs.length * CUTSCENE.plankPx).toBe(gorge!.w);
  });

  it("only lets a walker over it on a plank that is still up, then drops them all", () => {
    for (let t = 0; t <= def.durationMs; t += 50) {
      for (const actor of def.actors) {
        const at = actorAt(actor, t);
        if (!at || at.a === 0 || at.x < gorge!.x || at.x >= gorge!.x + gorge!.w) continue;
        const plank = gorge!.planks[Math.floor((at.x - gorge!.x) / CUTSCENE.plankPx)]!;
        expect(actorAt(plank, t)!.z, `${actor.model} at ${t} ms`).toBe(0);
      }
    }
    for (const plank of gorge!.planks) expect(actorAt(plank, def.durationMs)!.a).toBe(0);
  });
});

describe("biome intros", () => {
  const cast = (id: "toPeaks" | "toDesert" | "toCrypt" | "toCastle"): string => CUTSCENES[id].actors.map((a) => a.model).join();

  it("shows each boss falling and the Lord taking her on", () => {
    expect(cast("toPeaks")).toContain("goblinKing");
    expect(cast("toDesert")).toContain("frostGiant");
    expect(cast("toCrypt")).toContain("sandTyrant");
    expect(cast("toCastle")).toContain("boneLich");
    for (const id of ["toPeaks", "toDesert", "toCrypt", "toCastle"] as const) {
      expect(cast(id)).toContain("monsterLord");
      expect(cast(id)).toContain("beloved");
    }
  });

  it("stages the road to the castle as its own scene, with her caged", () => {
    expect(cast("toCastle")).toContain("cage");
    expect(cast("toPeaks")).not.toContain("cage");
  });
});

describe("kidnap scenes", () => {
  const MINIONS = { cursedForest: ["runner", "brute", "slinger"], frozenPeaks: ["frostImp", "iceShaman", "yeti", "snowWolf"], scorchedDesert: ["sandRaider", "scorpion", "dustMage", "mummy"], sunkenCrypt: ["skeleton", "ghoul", "boneArcher", "bloatedCorpse"] };

  it("are carried out by the minions of their own biome, a different set for each", () => {
    for (const biome of BIOMES) {
      for (const id of biome.kidnaps) {
        const def = CUTSCENES[id];
        const cast = def.actors.map((a) => a.model as string);
        const own: string[] = MINIONS[biome.id as keyof typeof MINIONS];
        expect(def.biome, id).toBe(biome.id);
        expect(cast.filter((m) => Object.values(MINIONS).flat().includes(m) && !own.includes(m)), id).toEqual([]);
        expect(cast.some((m) => own.includes(m)), id).toBe(true);
        expect(cast, id).toEqual(expect.arrayContaining(["knight", "beloved"]));
      }
    }
    expect(BIOMES.filter((b) => b.kidnaps.length > 0).map((b) => b.id)).toEqual(["cursedForest", "frozenPeaks", "scorchedDesert", "sunkenCrypt"]);
  });
});

/** Every 20 ms of a scene. */
const times = (ms: number): number[] => Array.from({ length: ms / 20 + 1 }, (_, i) => i * 20);
const seen = { flash: true, reducedMotion: false };
const actors = (id: "opening" | "ending", models: string[]): CutActor[] => CUTSCENES[id].actors.filter((a) => models.includes(a.model));
const visible = (actor: CutActor, t: number): boolean => (actorAt(actor, t)?.a ?? 0) > 0;

describe("curtain", () => {
  const def = CUTSCENES.opening;
  const { from, to } = def.dark!;

  it("flashes white, cuts to black, then lifts", () => {
    expect(curtainAt(def, 0, seen).alpha).toBe(0);
    expect(curtainAt(def, def.flashAt!, seen)).toEqual({ color: 0xffffff, alpha: CUTSCENE.flashAlpha });
    expect(curtainAt(def, from, seen)).toEqual({ color: 0x000000, alpha: 1 });
    const lifting = curtainAt(def, to - CUTSCENE.darkFadeMs / 2, seen).alpha;
    expect(lifting).toBeGreaterThan(0);
    expect(lifting).toBeLessThan(1);
    expect(curtainAt(def, to, seen).alpha).toBe(0);
  });

  it("never flashes with flashes off, and only cuts with reduced motion", () => {
    for (const t of times(def.durationMs)) {
      const still = curtainAt(def, t, { flash: false, reducedMotion: false });
      if (still.alpha > 0) expect(still.color, `${t}`).toBe(0x000000);
      expect([0, 1], `${t}`).toContain(curtainAt(def, t, { flash: false, reducedMotion: true }).alpha);
    }
  });

  it("stays away from scenes without one", () => {
    for (const t of times(CUTSCENES.kidnap1.durationMs)) expect(curtainAt(CUTSCENES.kidnap1, t, seen).alpha).toBe(0);
  });
});

describe("opening", () => {
  const def = CUTSCENES.opening;
  const { from, to } = def.dark!;
  const daughters = actors("opening", ["daughterElder", "daughterYounger"]);
  const monsters = actors("opening", ["runner", "brute"]);
  const ribbons = actors("opening", ["ribbonElder", "ribbonYounger"]);
  const black = (t: number): boolean => curtainAt(def, t, seen).color === 0 && curtainAt(def, t, seen).alpha === 1;

  it("starts with the whole family at the fire, and monsters only later", () => {
    expect(daughters).toHaveLength(2);
    for (const a of [...daughters, ...actors("opening", ["knight", "beloved", "campfire"])]) expect(visible(a, 0), a.model).toBe(true);
    for (const m of monsters) expect(visible(m, 0), m.model).toBe(false);
  });

  it("never shows a child harmed: no monster gets near, and the girls go while the screen is black", () => {
    for (const girl of daughters) {
      for (const t of times(def.durationMs)) {
        if (!visible(girl, t) || black(t)) continue;
        expect(t, girl.model).toBeLessThan(from);
        for (const m of monsters.filter((m) => visible(m, t))) {
          expect(Math.abs(actorAt(m, t)!.x - actorAt(girl, t)!.x), `${m.model} at ${t}`).toBeGreaterThanOrEqual(48);
        }
      }
    }
  });

  it("leaves two ribbons and a kneeling knight when the dark lifts, then carries his wife off", () => {
    expect(ribbons).toHaveLength(2);
    const [kneel] = actors("opening", ["knightKneel"]);
    const [wife] = actors("opening", ["beloved"]);
    for (const r of ribbons) {
      expect(visible(r, from - 20)).toBe(false);
      expect(visible(r, to)).toBe(true);
      expect(visible(r, def.durationMs)).toBe(true);
    }
    expect(visible(kneel!, to)).toBe(true);
    expect(actorAt(wife!, def.durationMs)!.x).toBeGreaterThan(480);
    expect(def.captions.at(-1)!.text).toMatch(/swears/);
  });
});

describe("ending", () => {
  const def = CUTSCENES.ending;

  it("brings husband and wife together, then remembers both daughters", () => {
    const [knight] = actors("ending", ["knight"]);
    const [wife] = actors("ending", ["beloved"]);
    const at = (a: CutActor): number => actorAt(a, def.durationMs)!.x;
    expect(visible(knight!, def.durationMs) && visible(wife!, def.durationMs)).toBe(true);
    expect(Math.abs(at(knight!) - at(wife!))).toBeLessThanOrEqual(24);
    const ribbons = actors("ending", ["ribbonElder", "ribbonYounger"]);
    expect(ribbons).toHaveLength(2);
    for (const r of ribbons) expect(visible(r, def.durationMs)).toBe(true);
    expect(def.captions.some((c) => c.text.includes("daughters"))).toBe(true);
  });
});
