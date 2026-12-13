import { describe, expect, it } from "vitest";
import { BIOMES } from "../src/data/levels";
import { actorAt, CUTSCENE, CUTSCENES, depthOf, type CutActor } from "../src/data/cutscenes";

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
  const cast = (id: "toPeaks" | "toCastle"): string => CUTSCENES[id].actors.map((a) => a.model).join();

  it("shows each boss falling and the Lord taking her on", () => {
    expect(cast("toPeaks")).toContain("goblinKing");
    expect(cast("toCastle")).toContain("frostGiant");
    for (const id of ["toPeaks", "toCastle"] as const) {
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
  const MINIONS = { cursedForest: ["runner", "brute", "slinger"], frozenPeaks: ["frostImp", "iceShaman", "yeti", "snowWolf"] };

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
    expect(BIOMES.filter((b) => b.kidnaps.length > 0).map((b) => b.id)).toEqual(["cursedForest", "frozenPeaks"]);
  });
});
