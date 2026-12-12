import type { Grid } from "../game/path";
import type { ModelName } from "../stack/models";
import type { EnemyId, Vec } from "./shared";

type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
/** forest-01 .. forest-15 and the castle; parseLevel rejects the numbers the type lets through. */
export type LevelId = `forest-${"0" | "1"}${Digit}` | "castle";
export type BiomeId = "cursedForest" | "castle";

export interface TilePos {
  tx: number;
  ty: number;
}

export interface WaveEntry {
  enemy: EnemyId;
  count: number;
}

/** In tiles. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The rect includes the arena's 1-tile ring. */
export interface ArenaDef extends Rect {
  waves: WaveEntry[][];
  optional?: boolean;
}

export interface PropDef {
  model: ModelName;
  tx: number;
  ty: number;
  angle?: number;
  landmark?: boolean;
}

/**
 * One character per 16 px tile:
 * `.` `,` grass; main route `=` path, `H` bridge, `S` stairs, `D` arena gate, `P` start, `G` goal;
 * side trail `-` trail, `h` bridge, `s` stairs, `d` optional arena gate, `C` chest;
 * `E` enemy spawn (inside arenas); solid `#` tree or wall, `o` boulder, `~` chasm, `%` cliff face.
 */
export interface LevelDef {
  id: LevelId;
  name: string;
  biome: BiomeId;
  tiles: string[];
  arenas: ArenaDef[];
  props: PropDef[];
  canopy: Rect[];
  decorSeed: number;
}

export interface ArenaInfo {
  index: number;
  rect: Rect;
  /** The rect without its ring. */
  inner: Rect;
  gates: TilePos[];
  /** Pixel centres of the arena's `E` tiles. */
  spawns: Vec[];
  waves: WaveEntry[][];
  optional: boolean;
}

export interface LevelMap extends Grid {
  def: LevelDef;
  /** The character at a tile; "#" outside the map. */
  tile(tx: number, ty: number): string;
  /** Pixel centres. */
  start: Vec;
  goal: Vec;
  chests: Vec[];
  arenas: ArenaInfo[];
  /** Closes or opens every gate of an arena; solid() follows it. */
  setGates(arena: number, closed: boolean): void;
}

export interface BiomeArt {
  /** Image keys. */
  ground: string;
  cliff: string;
  trees: ModelName[];
  boulder: ModelName;
  gate: ModelName;
  /** Back to front. */
  parallax: { key: string; factor: number; y: number }[];
  /** Colour seen through the chasm behind the backdrop. */
  fog: number;
}
