import { describe, expect, it } from "vitest";
import { actorAt, CUTSCENE, CUTSCENES, depthOf, type CutActor } from "../src/data/cutscenes";

const SCENERY = ["treeOak", "treePine", "totem", "wall", "pillar", "torch"];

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

  it("draws a caged prisoner over the cage, not hidden inside it", () => {
    for (const def of Object.values(CUTSCENES)) {
      const cage = def.actors.find((a) => a.model === "cage");
      if (!cage) continue;
      const her = def.actors.find((a) => a.model === "beloved")!;
      // Ties draw in list order.
      const over = depths(her)[0]! - depths(cage)[0]! || def.actors.indexOf(her) - def.actors.indexOf(cage);
      expect(over, def.id).toBeGreaterThan(0);
    }
  });
});
