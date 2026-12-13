import { describe, expect, it, vi } from "vitest";
import { actorAt, captionAt, CUTSCENE, CUTSCENES, CutscenePlayer, walkedAt, type CutActor } from "../src/data/cutscenes";
import { MODELS } from "../src/stack/models";
import type { CutsceneId } from "../src/types/flow";

const ids = Object.keys(CUTSCENES) as CutsceneId[];

describe("scene data", () => {
  it("keeps the story scenes between 4 and 6 seconds and the ending within 12", () => {
    for (const id of ids.filter((i) => i !== "ending" && i !== "opening")) {
      expect(CUTSCENES[id].durationMs).toBeGreaterThanOrEqual(4000);
      expect(CUTSCENES[id].durationMs).toBeLessThanOrEqual(6000);
    }
    expect(CUTSCENES.ending.durationMs).toBeLessThanOrEqual(12_000);
    expect(CUTSCENES.opening.durationMs).toBeGreaterThanOrEqual(10_000);
    expect(CUTSCENES.opening.durationMs).toBeLessThanOrEqual(14_000);
  });

  it("uses only registered models", () => {
    for (const id of ids) for (const actor of CUTSCENES[id].actors) expect(MODELS[actor.model], `${id}: ${actor.model}`).toBeDefined();
  });

  it("is keyed by its own id with ordered times inside the scene", () => {
    for (const id of ids) {
      const def = CUTSCENES[id];
      expect(def.id).toBe(id);
      for (const actor of def.actors) {
        expect(actor.keys.length).toBeGreaterThan(0);
        actor.keys.forEach((k, i) => {
          expect(k.t).toBeGreaterThanOrEqual(0);
          expect(k.t).toBeLessThanOrEqual(def.durationMs);
          if (i > 0) expect(k.t).toBeGreaterThanOrEqual(actor.keys[i - 1]!.t);
          expect(k.a ?? 1).toBeGreaterThanOrEqual(0);
          expect(k.a ?? 1).toBeLessThanOrEqual(1);
        });
      }
      def.captions.forEach((c, i) => {
        expect(c.text).not.toBe("");
        expect(c.t).toBeLessThan(def.durationMs);
        if (i > 0) expect(c.t).toBeGreaterThan(def.captions[i - 1]!.t);
      });
      expect(def.captions[0]?.t).toBe(0);
    }
  });

  it("shows every scene's cast at some moment inside the scene", () => {
    for (const id of ids) {
      const def = CUTSCENES[id];
      for (const actor of def.actors) {
        const seen = Array.from({ length: 101 }, (_, i) => actorAt(actor, (def.durationMs * i) / 100)).some((p) => p && p.a > 0);
        expect(seen, `${id}: ${actor.model}`).toBe(true);
      }
    }
  });
});

describe("desert story", () => {
  const cast = (id: CutsceneId): string[] => CUTSCENES[id].actors.map((a) => a.model);

  it("shows what each caption names, and leaves for the crypt and then the castle", () => {
    expect(cast("desertKidnap2")).toEqual(expect.arrayContaining(["mummy", "cage", "well"]));
    expect(cast("desertKidnap3")).toEqual(expect.arrayContaining(["dustMage", "scorpion"]));
    expect(cast("toCrypt")).toEqual(expect.arrayContaining(["sandTyrant", "pillar", "cage", "beloved", "knight"]));
    expect(cast("toCastle")).toEqual(expect.arrayContaining(["boneLich", "pillar", "cage", "beloved", "knight"]));
  });
});

describe("crypt story", () => {
  const cast = (id: CutsceneId): string[] => CUTSCENES[id].actors.map((a) => a.model);

  it("shows what each caption names", () => {
    expect(cast("cryptKidnap1")).toEqual(expect.arrayContaining(["skeleton", "tombstone", "beloved", "knight"]));
    expect(cast("cryptKidnap2")).toEqual(expect.arrayContaining(["ghoul", "sarcophagus", "lantern"]));
    expect(cast("cryptKidnap3")).toEqual(expect.arrayContaining(["boneArcher", "boneArrow"]));
    expect(cast("toCrypt")).toEqual(expect.arrayContaining(["lantern", "tombstone"]));
    expect(cast("toCastle")).toEqual(expect.arrayContaining(["skeleton", "angelStatue"]));
  });

  it("takes her below ground where a caption says down", () => {
    for (const id of ["cryptKidnap1", "toCrypt"] as const) {
      const her = CUTSCENES[id].actors.find((a) => a.model === "beloved")!;
      expect(Math.min(...her.keys.map((k) => k.z ?? 0)), id).toBeLessThan(0);
    }
  });
});

describe("sampling", () => {
  const actor: CutActor = {
    model: "knight",
    keys: [
      { t: 100, x: 0, y: 10, facing: 0 },
      { t: 300, x: 100, y: 10, facing: 2, z: 4, a: 0 },
    ],
  };

  it("is hidden before its first key, interpolates between keys and holds the last", () => {
    expect(actorAt(actor, 99)).toBeNull();
    expect(actorAt(actor, 200)).toEqual({ x: 50, y: 10, facing: 1, z: 2, a: 0.5 });
    expect(actorAt(actor, 9999)).toEqual({ x: 100, y: 10, facing: 2, z: 4, a: 0 });
  });

  it("counts the walked distance", () => {
    expect(walkedAt(actor, 50)).toBe(0);
    expect(walkedAt(actor, 200)).toBe(50);
    expect(walkedAt(actor, 9999)).toBe(100);
  });

  it("picks the latest caption that has started", () => {
    const def = CUTSCENES.kidnap1;
    expect(captionAt(def, 0)).toBe(def.captions[0]!.text);
    expect(captionAt(def, def.durationMs)).toBe(def.captions.at(-1)!.text);
  });
});

describe("CutscenePlayer", () => {
  const def = CUTSCENES.kidnap1;

  it("calls done once when the time runs out, whatever happens after", () => {
    const done = vi.fn();
    const player = new CutscenePlayer(def, done);
    player.update(def.durationMs - 1);
    expect(done).not.toHaveBeenCalled();
    player.update(1);
    player.update(1000);
    player.skip();
    expect(done).toHaveBeenCalledTimes(1);
    expect(player.finished).toBe(true);
  });

  it("calls done exactly once however often skip is pressed, and not again when the time would run out", () => {
    const done = vi.fn();
    const player = new CutscenePlayer(def, done);
    player.update(CUTSCENE.skipGraceMs);
    player.skip();
    player.skip();
    player.update(def.durationMs);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("ignores a skip in the first moments", () => {
    const done = vi.fn();
    const player = new CutscenePlayer(def, done);
    player.skip();
    player.update(CUTSCENE.skipGraceMs - 1);
    player.skip();
    expect(done).not.toHaveBeenCalled();
    player.update(1);
    player.skip();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("does not run past its duration", () => {
    const player = new CutscenePlayer(def, () => {});
    player.update(1e9);
    expect(player.timeMs).toBe(def.durationMs);
  });
});
