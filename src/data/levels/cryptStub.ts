import type { LevelDef, LevelId, PropDef, Rect } from "../../types/level";
import type { EnemyId } from "../../types/shared";
import type { ModelName } from "../../stack/models";

const SWAP: Partial<Record<EnemyId, EnemyId>> = {
  sandRaider: "skeleton",
  scorpion: "ghoul",
  dustMage: "boneArcher",
  mummy: "bloatedCorpse",
  sandTyrant: "boneLich",
};
const MODEL: Partial<Record<ModelName, ModelName>> = {
  cactus: "deadTree",
  palm: "cryptColumn",
  sandRock: "tombstone",
  obelisk: "angelStatue",
  well: "lantern",
  awning: "lantern",
};

/**
 * shortcut: a stand-in crypt level made by flipping a desert level upside down and swapping creatures, props and
 * zones, so the game runs end to end before the real crypt maps exist. Delete once every crypt level is drawn.
 */
export function mirrorLevel(src: LevelDef, id: LevelId, name: string): LevelDef {
  const h = src.tiles.length;
  const fy = (y: number, span = 1): number => h - y - span;
  const flip = <T extends Rect>(r: T): T => ({ ...r, y: fy(r.y, r.h) });
  const props: PropDef[] = src.props.map((p) => ({ ...p, model: MODEL[p.model] ?? p.model, ty: fy(p.ty), angle: (p.angle ?? 0) + Math.PI }));
  return {
    id,
    name,
    biome: "sunkenCrypt",
    tiles: [...src.tiles].reverse(),
    arenas: src.arenas.map((a) => ({
      ...flip(a),
      waves: a.waves.map((wave) => wave.map((e) => ({ ...e, enemy: SWAP[e.enemy] ?? e.enemy }))),
    })),
    props,
    canopy: src.canopy.map(flip),
    zones: (src.zones ?? []).map((z) => ({ ...flip(z), kind: z.kind === "quicksand" ? "grasp" : "lantern" })),
    decorSeed: src.decorSeed + 3000,
  };
}
