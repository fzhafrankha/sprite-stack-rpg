import type { LevelDef, LevelId, PropDef, Rect } from "../../types/level";
import type { EnemyId } from "../../types/shared";
import type { ModelName } from "../../stack/models";
import type { ZoneDef } from "../../types/status";

/** The desert creature that stands in for each peaks one. */
const SWAP: Partial<Record<EnemyId, EnemyId>> = {
  frostImp: "sandRaider",
  snowWolf: "scorpion",
  iceShaman: "dustMage",
  yeti: "mummy",
  frostGiant: "sandTyrant",
};
const MODEL: Partial<Record<ModelName, ModelName>> = { treeSnow: "cactus", treeBare: "palm", iceBoulder: "sandRock", cairn: "obelisk" };
const holds = (z: Rect, p: PropDef): boolean => p.tx >= z.x && p.tx < z.x + z.w && p.ty >= z.y && p.ty < z.y + z.h;

/**
 * shortcut: a stand-in desert level made by flipping a peaks level upside down and swapping creatures, props and
 * zones, so the game runs end to end before the real desert maps exist. Delete once every desert level is drawn.
 */
export function mirrorLevel(src: LevelDef, id: LevelId, name: string): LevelDef {
  const h = src.tiles.length;
  const fy = (y: number, span = 1): number => h - y - span;
  // Campfires become oases and shade in turn; ice is left out (quicksand may not lie across the road).
  const zones: ZoneDef[] = (src.zones ?? [])
    .filter((z) => z.kind === "campfire")
    .map((z, i) => ({ ...z, y: fy(z.y, z.h), kind: i % 2 === 0 ? "oasis" : "shade" }));
  const props = src.props.map((p) => ({ ...p, ty: fy(p.ty), angle: (p.angle ?? 0) + Math.PI }));
  return {
    id,
    name,
    biome: "scorchedDesert",
    tiles: [...src.tiles].reverse(),
    arenas: src.arenas.map((a) => ({
      ...a,
      y: fy(a.y, a.h),
      waves: a.waves.map((wave) => wave.map((e) => ({ ...e, enemy: SWAP[e.enemy] ?? e.enemy }))),
    })),
    props: props.map((p) => ({
      ...p,
      model: p.model !== "campfire" ? (MODEL[p.model] ?? p.model) : zones.some((z) => z.kind === "shade" && holds(z, p)) ? "awning" : "well",
    })),
    canopy: src.canopy.map((c) => ({ ...c, y: fy(c.y, c.h) })),
    zones,
    decorSeed: src.decorSeed + 2000,
  };
}
