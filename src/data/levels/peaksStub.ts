import type { LevelDef, LevelId } from "../../types/level";
import type { EnemyId } from "../../types/shared";

/** The peaks creature that stands in for each forest one. */
const SWAP: Partial<Record<EnemyId, EnemyId>> = {
  grunt: "frostImp",
  slinger: "iceShaman",
  brute: "yeti",
  runner: "snowWolf",
  goblinKing: "frostGiant",
};

/**
 * shortcut: a stand-in peaks level made by mirroring a forest level (x, or x and y) and swapping its creatures,
 * so the game runs end to end before the real peaks maps exist. Delete this file once every peaks level is drawn.
 */
export function mirrorLevel(src: LevelDef, id: LevelId, name: string, flipY: boolean): LevelDef {
  const w = src.tiles[0]!.length;
  const h = src.tiles.length;
  const fx = (x: number, span = 1): number => w - x - span;
  const fy = (y: number, span = 1): number => (flipY ? h - y - span : y);
  // No flowers in the snow.
  const rows = src.tiles.map((r) => [...r].reverse().join("").replaceAll(",", "."));
  return {
    id,
    name,
    biome: "frozenPeaks",
    tiles: flipY ? rows.reverse() : rows,
    arenas: src.arenas.map((a) => ({
      ...a,
      x: fx(a.x, a.w),
      y: fy(a.y, a.h),
      waves: a.waves.map((wave) => wave.map((e) => ({ ...e, enemy: SWAP[e.enemy] ?? e.enemy }))),
    })),
    props: src.props.map((p) => ({ ...p, tx: fx(p.tx), ty: fy(p.ty), angle: flipY ? (p.angle ?? 0) + Math.PI : Math.PI - (p.angle ?? 0) })),
    canopy: src.canopy.map((c) => ({ ...c, x: fx(c.x, c.w), y: fy(c.y, c.h) })),
    decorSeed: src.decorSeed + 1000,
  };
}
