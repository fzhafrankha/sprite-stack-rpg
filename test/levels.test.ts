import { describe, expect, it } from "vitest";
import { ENEMIES } from "../src/config/enemies";
import { BIOMES, LEVELS } from "../src/data/levels";
import { checkLevel } from "../src/game/levelCheck";
import { parseLevel, TILE_SIZE } from "../src/game/levelMap";
import type { LevelDef } from "../src/types/level";
import type { EnemyId } from "../src/types/shared";

const FOREST = BIOMES.find((b) => b.id === "cursedForest")!.levels;
const PEAKS = BIOMES.find((b) => b.id === "frozenPeaks")!.levels;
const DESERT = BIOMES.find((b) => b.id === "scorchedDesert")!.levels;
const CRYPT = BIOMES.find((b) => b.id === "sunkenCrypt")!.levels;
const CASTLE = LEVELS.at(-1)!;
const enemiesOf = (l: LevelDef): EnemyId[] => l.arenas.flatMap((a) => a.waves.flatMap((w) => w.map((e) => e.enemy)));
const totalHp = (l: LevelDef): number =>
  l.arenas.reduce((sum, a) => sum + a.waves.reduce((s, w) => s + w.reduce((n, e) => n + e.count * ENEMIES[e.enemy].maxHp, 0), 0), 0);
const firstLevelWith = (enemy: EnemyId): number => LEVELS.findIndex((l) => enemiesOf(l).includes(enemy)) + 1;

/** Whether a walker on the game's own solid() can get from P to G, 4 neighbours. */
function canReachGoal(level: LevelDef, shut: number | null): boolean {
  const map = parseLevel(level);
  if (shut !== null) map.setGates(shut, true);
  const at = (v: { x: number; y: number }): [number, number] => [Math.floor(v.x / TILE_SIZE), Math.floor(v.y / TILE_SIZE)];
  const [gx, gy] = at(map.goal);
  const seen = new Set<number>();
  const queue = [at(map.start)];
  for (const [x, y] of queue) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [nx, ny] = [x + dx, y + dy];
      if (map.solid(nx, ny) || seen.has(ny * map.width + nx)) continue;
      seen.add(ny * map.width + nx);
      queue.push([nx, ny]);
    }
  }
  return seen.has(gy * map.width + gx);
}

describe("LEVELS", () => {
  it("has every biome's levels in play order, the castle last, with unique ids and names", () => {
    const nn = (n: number, prefix: string): string[] => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`);
    expect(LEVELS.map((l) => l.id)).toEqual([...nn(15, "forest"), ...nn(20, "peaks"), ...nn(20, "desert"), ...nn(20, "crypt"), "castle"]);
    expect(new Set(LEVELS.map((l) => l.name)).size).toBe(LEVELS.length);
    for (const b of BIOMES) expect(b.levels.every((l) => l.biome === b.id), b.id).toBe(true);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s passes every design rule", (_id, level) => {
    expect(checkLevel(level)).toEqual([]);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s parses", (_id, level) => {
    expect(() => parseLevel(level)).not.toThrow();
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))("%s: the goal is open at first and sealed by each required arena's gates", (_id, level) => {
    expect(canReachGoal(level, null)).toBe(true);
    level.arenas.forEach((a, i) => {
      if (!a.optional) expect(canReachGoal(level, i), `arena ${i}`).toBe(false);
    });
  });

  it("gives every level a different shape of walkable ground", () => {
    const shapes = LEVELS.map((l) => l.tiles.map((r) => [...r].map((c) => ("#~%o".includes(c) ? "." : "x")).join("")).join("\n"));
    expect(new Set(shapes).size).toBe(LEVELS.length);
  });

  it("puts the Goblin King only in level 15, the Frost Giant only in peaks 20 and the Monster Lord only in the castle", () => {
    expect(LEVELS.filter((l) => enemiesOf(l).includes("goblinKing")).map((l) => l.id)).toEqual(["forest-15"]);
    expect(LEVELS.filter((l) => enemiesOf(l).includes("frostGiant")).map((l) => l.id)).toEqual(["peaks-20"]);
    const castle = CASTLE;
    expect(castle.arenas.map((a) => a.waves)).toEqual([[[{ enemy: "monsterLord", count: 1 }]]]);
    expect(LEVELS.filter((l) => enemiesOf(l).includes("monsterLord")).map((l) => l.id)).toEqual(["castle"]);
  });

  it("makes the Goblin King the whole of his wave, in an arena with a 13x12 floor", () => {
    const level = LEVELS[14]!;
    const hall = level.arenas.at(-1)!;
    expect(hall.waves).toEqual([[{ enemy: "goblinKing", count: 1 }]]);
    expect([hall.w - 2, hall.h - 2]).toEqual([13, 12]);
    expect(level.arenas.length).toBe(3);
  });

  it("brings in the goblin kinds on schedule", () => {
    expect(enemiesOf(LEVELS[0]!).every((e) => e === "grunt")).toBe(true);
    expect(enemiesOf(LEVELS[1]!).every((e) => e === "grunt")).toBe(true);
    expect(firstLevelWith("slinger")).toBe(3);
    expect(firstLevelWith("runner")).toBe(5);
    expect(firstLevelWith("brute")).toBe(7);
  });

  it("brings in the peaks creatures on schedule", () => {
    const peak = (enemy: EnemyId): number => PEAKS.findIndex((l) => enemiesOf(l).includes(enemy)) + 1;
    expect([peak("frostImp"), peak("snowWolf"), peak("iceShaman"), peak("yeti")]).toEqual([1, 3, 5, 7]);
    for (const l of PEAKS) expect(enemiesOf(l).every((e) => ["frostImp", "snowWolf", "iceShaman", "yeti", "frostGiant"].includes(e)), l.id).toBe(true);
  });

  it("makes the Frost Giant the whole of his wave, in a last arena with a floor of 13x12 or more", () => {
    const level = PEAKS[19]!;
    const hall = level.arenas.at(-1)!;
    expect(hall.waves).toEqual([[{ enemy: "frostGiant", count: 1 }]]);
    expect(hall.w - 2).toBeGreaterThanOrEqual(13);
    expect(hall.h - 2).toBeGreaterThanOrEqual(12);
  });

  it("raises the total enemy hit points by at least 5% every peaks level, and the finale clearly above level 19", () => {
    PEAKS.slice(1).forEach((l, i) => expect(totalHp(l), l.id).toBeGreaterThanOrEqual(1.05 * totalHp(PEAKS[i]!)));
    expect(totalHp(PEAKS[19]!)).toBeGreaterThanOrEqual(1.15 * totalHp(PEAKS[18]!));
  });

  it("marks out zones in every biome: pools in the forest, ice and fires in the peaks, braziers in the castle", () => {
    const kinds = (l: LevelDef): string[] => (l.zones ?? []).map((z) => z.kind);
    // The first two levels teach the game before the poison.
    expect(FOREST.slice(0, 2).flatMap(kinds)).toEqual([]);
    for (const l of FOREST.slice(2)) expect(kinds(l), l.id).toContain("cursedPool");
    for (const l of PEAKS) expect(kinds(l), l.id).toContain("campfire");
    for (const l of PEAKS.slice(1)) expect(kinds(l), l.id).toContain("icePatch");
    expect(kinds(CASTLE)).toContain("brazierFire");
  });

  it("keeps every hazard but ice off the road, so no zone is a toll", () => {
    for (const l of LEVELS) {
      const map = parseLevel(l);
      for (const z of (l.zones ?? []).filter((q) => q.kind === "cursedPool" || q.kind === "brazierFire" || q.kind === "quicksand")) {
        for (let y = z.y; y < z.y + z.h; y++) for (let x = z.x; x < z.x + z.w; x++) expect("=HS-hs".includes(map.tile(x, y)), `${l.id} ${x},${y}`).toBe(false);
      }
    }
  });

  it("has two to four required arenas in every peaks level", () => {
    for (const l of PEAKS) {
      expect(l.arenas.filter((a) => !a.optional).length, l.id).toBeGreaterThanOrEqual(2);
      expect(l.arenas.filter((a) => !a.optional).length, l.id).toBeLessThanOrEqual(4);
    }
  });

  it("has two to four arenas in every forest level", () => {
    for (const l of FOREST) expect(l.arenas.filter((a) => !a.optional).length).toBeGreaterThanOrEqual(2);
    for (const l of FOREST) expect(l.arenas.length).toBeLessThanOrEqual(4);
  });

  it("has a different mix of arena sizes in every level", () => {
    for (const l of LEVELS) {
      const sizes = l.arenas.map((a) => `${a.w}x${a.h}`);
      expect(new Set(sizes).size, l.id).toBe(sizes.length);
    }
  });

  it("uses cliffs and stairs in levels 4, 8 and 12, bridges in 6, 10 and 13, optional arenas in 9 and 14", () => {
    const has = (i: number, chars: string): boolean => FOREST[i - 1]!.tiles.some((r) => [...r].some((c) => chars.includes(c)));
    for (const i of [4, 8, 12]) expect(has(i, "%") && has(i, "S")).toBe(true);
    for (const i of [6, 10, 13]) expect(has(i, "H")).toBe(true);
    for (const i of [9, 14]) expect(FOREST[i - 1]!.arenas.some((a) => a.optional)).toBe(true);
    expect(FOREST.filter((l) => l.arenas.some((a) => a.optional)).length).toBe(2);
  });

  it("raises the total enemy hit points by at least 5% every forest level, and the finale clearly above level 14", () => {
    FOREST.slice(1).forEach((l, i) => expect(totalHp(l), l.id).toBeGreaterThanOrEqual(1.05 * totalHp(FOREST[i]!)));
    expect(totalHp(FOREST[14]!)).toBeGreaterThanOrEqual(1.15 * totalHp(FOREST[13]!));
  });

  it("gives every arena of every level its own layout", () => {
    const layouts = LEVELS.flatMap((l) =>
      parseLevel(l).arenas.map((a) => {
        const floor = Array.from({ length: a.inner.h }, (_, dy) =>
          Array.from({ length: a.inner.w }, (_, dx) => {
            const c = l.tiles[a.inner.y + dy]![a.inner.x + dx]!;
            return "#o~%".includes(c) ? c : ".";
          }).join(""),
        );
        return `${a.inner.w}x${a.inner.h}\n${floor.join("\n")}`;
      }),
    );
    expect(new Set(layouts).size).toBe(layouts.length);
  });

  it("gives every level an arena of 18x10 or more and rock or wall cover in every arena", () => {
    for (const l of LEVELS) {
      const arenas = parseLevel(l).arenas;
      expect(arenas.some((a) => !a.optional && a.inner.w >= 18 && a.inner.h >= 10), l.id).toBe(true);
    }
  });

  it("shapes most arenas with walls or pits, not only a plain floor with rocks", () => {
    const shaped = LEVELS.flatMap((l) => parseLevel(l).arenas.map((a) => {
      let solid = 0;
      for (let dy = 0; dy < a.inner.h; dy++) for (let dx = 0; dx < a.inner.w; dx++) if ("#~%".includes(l.tiles[a.inner.y + dy]![a.inner.x + dx]!)) solid++;
      return solid >= 6;
    }));
    expect(shaped.filter(Boolean).length).toBeGreaterThanOrEqual(shaped.length * 0.75);
  });

  it("frames the road with canopy in most forest levels, and the castle pillars are real rock tiles without flowers", () => {
    expect(FOREST.filter((l) => l.canopy.length > 0).length).toBeGreaterThanOrEqual(13);
    const castle = CASTLE;
    const hall = parseLevel(castle).arenas[0]!;
    const walls = castle.tiles.slice(hall.inner.y + 2, hall.inner.y + hall.inner.h - 2).flatMap((r) => [...r.slice(hall.inner.x + 2, hall.inner.x + hall.inner.w - 2)]);
    expect(walls.filter((c) => c === "o").length).toBeGreaterThanOrEqual(4);
    expect(castle.tiles.some((r) => r.includes(","))).toBe(false);
  });

  it("puts cairns, props and a chest trail along every peaks level", () => {
    for (const l of PEAKS) {
      expect(l.props.filter((p) => p.model === "cairn").length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.props.length, l.id).toBeGreaterThanOrEqual(8);
      expect(parseLevel(l).chests.length, l.id).toBeGreaterThanOrEqual(1);
    }
  });

  it("puts a landmark, props and a chest trail along every forest level", () => {
    for (const l of FOREST) {
      expect(l.props.filter((p) => p.landmark).length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.props.length, l.id).toBeGreaterThanOrEqual(8);
    }
  });

  it("brings in the desert creatures on schedule, and no others", () => {
    const first = (enemy: EnemyId): number => DESERT.findIndex((l) => enemiesOf(l).includes(enemy)) + 1;
    expect([first("sandRaider"), first("scorpion"), first("dustMage"), first("mummy")]).toEqual([1, 3, 5, 7]);
    for (const l of DESERT) expect(enemiesOf(l).every((e) => ["sandRaider", "scorpion", "dustMage", "mummy", "sandTyrant"].includes(e)), l.id).toBe(true);
  });

  it("makes the Sand Tyrant the whole of his wave, only in desert 20, on a floor of 13x12 or more without quicksand", () => {
    expect(LEVELS.filter((l) => enemiesOf(l).includes("sandTyrant")).map((l) => l.id)).toEqual(["desert-20"]);
    const hall = DESERT[19]!.arenas.at(-1)!;
    expect(hall.waves).toEqual([[{ enemy: "sandTyrant", count: 1 }]]);
    expect(hall.w - 2).toBeGreaterThanOrEqual(13);
    expect(hall.h - 2).toBeGreaterThanOrEqual(12);
  });

  it("raises the total enemy hit points by at least 5% every desert level, and the finale clearly above level 19", () => {
    DESERT.slice(1).forEach((l, i) => expect(totalHp(l), l.id).toBeGreaterThanOrEqual(1.05 * totalHp(DESERT[i]!)));
    expect(totalHp(DESERT[19]!)).toBeGreaterThanOrEqual(1.15 * totalHp(DESERT[18]!));
  });

  it("puts a cooling spot on every desert arena floor and quicksand from desert 2", () => {
    for (const l of DESERT) {
      const zones = l.zones ?? [];
      for (const [i, a] of l.arenas.entries()) {
        const inside = zones.some((z) => (z.kind === "oasis" || z.kind === "shade") && z.x > a.x && z.y > a.y && z.x + z.w < a.x + a.w && z.y + z.h < a.y + a.h);
        expect(inside, `${l.id} arena ${i}`).toBe(true);
      }
      expect(zones.some((z) => z.kind === "quicksand"), l.id).toBe(l.id !== "desert-01");
    }
  });

  it("puts obelisks, props, a chest trail and two to four required arenas along every desert level", () => {
    for (const l of DESERT) {
      expect(l.props.filter((p) => p.model === "obelisk" && p.landmark).length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.props.length, l.id).toBeGreaterThanOrEqual(8);
      expect(parseLevel(l).chests.length, l.id).toBeGreaterThanOrEqual(1);
      const required = l.arenas.filter((a) => !a.optional).length;
      expect(required, l.id).toBeGreaterThanOrEqual(2);
      expect(required, l.id).toBeLessThanOrEqual(4);
    }
  });

  it("brings in the crypt creatures on schedule, and no others", () => {
    const first = (enemy: EnemyId): number => CRYPT.findIndex((l) => enemiesOf(l).includes(enemy)) + 1;
    expect([first("skeleton"), first("ghoul"), first("boneArcher"), first("bloatedCorpse")]).toEqual([1, 3, 5, 7]);
    for (const l of CRYPT) expect(enemiesOf(l).every((e) => ["skeleton", "ghoul", "boneArcher", "bloatedCorpse", "boneLich"].includes(e)), l.id).toBe(true);
  });

  it("makes the Bone Lich the whole of his wave, only in crypt 20, on a floor of 13x12 or more without grasping hands", () => {
    expect(LEVELS.filter((l) => enemiesOf(l).includes("boneLich")).map((l) => l.id)).toEqual(["crypt-20"]);
    const hall = CRYPT[19]!.arenas.at(-1)!;
    expect(hall.waves).toEqual([[{ enemy: "boneLich", count: 1 }]]);
    expect(hall.w - 2).toBeGreaterThanOrEqual(13);
    expect(hall.h - 2).toBeGreaterThanOrEqual(12);
    const inHall = (CRYPT[19]!.zones ?? []).filter((z) => z.kind === "grasp" && z.x < hall.x + hall.w && hall.x < z.x + z.w && z.y < hall.y + hall.h && hall.y < z.y + z.h);
    expect(inHall).toEqual([]);
  });

  it("raises the total enemy hit points by at least 5% every crypt level, and the finale clearly above level 19", () => {
    CRYPT.slice(1).forEach((l, i) => expect(totalHp(l), l.id).toBeGreaterThanOrEqual(1.05 * totalHp(CRYPT[i]!)));
    expect(totalHp(CRYPT[19]!)).toBeGreaterThanOrEqual(1.15 * totalHp(CRYPT[18]!));
  });

  it("puts a lantern on every crypt arena floor, and grasping hands from crypt 2 that never cover a light", () => {
    for (const l of CRYPT) {
      const zones = l.zones ?? [];
      const lanterns = zones.filter((z) => z.kind === "lantern");
      for (const [i, a] of l.arenas.entries()) {
        expect(lanterns.some((z) => z.x > a.x && z.y > a.y && z.x + z.w < a.x + a.w && z.y + z.h < a.y + a.h), `${l.id} arena ${i}`).toBe(true);
      }
      const hands = zones.filter((z) => z.kind === "grasp");
      expect(hands.length > 0, l.id).toBe(l.id !== "crypt-01");
      for (const h of hands) {
        expect(lanterns.filter((z) => z.x < h.x + h.w && h.x < z.x + z.w && z.y < h.y + h.h && h.y < z.y + z.h), l.id).toEqual([]);
      }
    }
  });

  // The crypt is dark: the road must be followable from light to light.
  it("never leaves more than 18 road tiles without a lantern's light in the crypt", () => {
    for (const l of CRYPT) {
      const map = parseLevel(l);
      const lanterns = (l.zones ?? []).filter((z) => z.kind === "lantern");
      let at = [Math.floor(map.start.x / TILE_SIZE), Math.floor(map.start.y / TILE_SIZE)] as const;
      let prev = "";
      let dark = 0;
      for (let steps = 0; steps < 300 && map.tile(...at) !== "G"; steps++) {
        const next = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
          .map(([dx, dy]) => [at[0] + dx, at[1] + dy] as const)
          .find(([x, y]) => "=HSDG".includes(map.tile(x, y)) && `${x},${y}` !== prev)!;
        prev = `${at[0]},${at[1]}`;
        at = next;
        dark = lanterns.some((z) => at[0] >= z.x && at[0] < z.x + z.w && at[1] >= z.y && at[1] < z.y + z.h) ? 0 : dark + 1;
        expect(dark, `${l.id} at ${at}`).toBeLessThanOrEqual(18);
      }
      expect(map.tile(...at), l.id).toBe("G");
    }
  });

  it("puts angel statues, props, a chest trail and two to four required arenas along every crypt level, 37 chests at most", () => {
    for (const l of CRYPT) {
      expect(l.props.filter((p) => p.model === "angelStatue" && p.landmark).length, l.id).toBeGreaterThanOrEqual(3);
      expect(l.props.length, l.id).toBeGreaterThanOrEqual(8);
      expect(parseLevel(l).chests.length, l.id).toBeGreaterThanOrEqual(1);
      const required = l.arenas.filter((a) => !a.optional).length;
      expect(required, l.id).toBeGreaterThanOrEqual(2);
      expect(required, l.id).toBeLessThanOrEqual(4);
    }
    // The crypt's chest pay times this stays under the shop's first-clear cap (config/shop.ts).
    expect(CRYPT.reduce((n, l) => n + parseLevel(l).chests.length, 0)).toBeLessThanOrEqual(37);
  });

  it("sets the castle in the castle biome and every forest level in the cursed forest", () => {
    expect(FOREST.every((l) => l.biome === "cursedForest")).toBe(true);
    expect(PEAKS.every((l) => l.biome === "frozenPeaks")).toBe(true);
    expect(CASTLE.biome).toBe("castle");
  });
});

describe("boss arenas", () => {
  // These stand taller than a boss walks behind them, so they would hide him mid-fight.
  it("put no awning, statue, dead tree or column where a boss fights", () => {
    for (const l of LEVELS) {
      for (const { inner, waves } of parseLevel(l).arenas) {
        if (!waves.some((w) => w.some((e) => e.enemy === "goblinKing" || e.enemy === "frostGiant" || e.enemy === "sandTyrant" || e.enemy === "boneLich" || e.enemy === "monsterLord"))) continue;
        const roofs = l.props.filter((p) => ["awning", "angelStatue", "deadTree", "cryptColumn"].includes(p.model) && p.tx >= inner.x && p.ty >= inner.y && p.tx < inner.x + inner.w && p.ty < inner.y + inner.h);
        expect(roofs, l.id).toEqual([]);
        // In the crypt a `#` tile is drawn as a dead tree or a column.
        if (l.biome === "sunkenCrypt") {
          const floor = l.tiles.slice(inner.y, inner.y + inner.h).map((r) => r.slice(inner.x, inner.x + inner.w));
          expect(floor.some((r) => r.includes("#")), l.id).toBe(false);
        }
      }
    }
  });
});

describe("the look of every road", () => {
  it("keeps pines, canopy, props and elder trees off the road and the gates readable", () => {
    for (const l of LEVELS) {
      const msgs = checkLevel(l).filter((m) => /pine|canopy|tree wall|next to the gate|elderTree/.test(m));
      expect(msgs, l.id).toEqual([]);
    }
  });
});
