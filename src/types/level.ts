import type { Grid } from "../game/path";
import type { ModelName } from "../stack/models";
import type { CutsceneId, TrackId } from "./flow";
import type { EnemyId, Vec } from "./shared";
import type { StatusId, WeatherId, ZoneDef, ZoneKind } from "./status";

type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
/** `<prefix>-NN` per biome, and the castle; parseLevel rejects any id that is not in LEVELS. */
export type LevelId = `forest-${"0" | "1"}${Digit}` | `peaks-${"0" | "1" | "2"}${Digit}` | `desert-${"0" | "1" | "2"}${Digit}` | `crypt-${"0" | "1" | "2"}${Digit}` | "castle";
export type BiomeId = "cursedForest" | "frozenPeaks" | "scorchedDesert" | "sunkenCrypt" | "castle";

/** One stretch of the journey: its levels in play order and what the game shows and plays there. */
export interface BiomeDef {
  id: BiomeId;
  /** Shown on its page of the level map. */
  name: string;
  levels: readonly LevelDef[];
  /** Music in its levels until a boss arena locks. */
  track: TrackId;
  /** The scene after the last level of the biome before; null for the first biome (the opening scene comes before it). */
  intro: CutsceneId | null;
  /** The scenes after its other levels, in turn; empty goes straight to the results. */
  kidnaps: readonly CutsceneId[];
  /** The HUD line once every arena is cleared. */
  objective: string;
  /** A status the biome itself puts on the hero (the peaks' cold, the desert's heat); null for none. */
  ambient: StatusId | null;
  /** The zone kinds that drain the ambient status while the hero stands in them; empty without one. */
  relief: readonly ZoneKind[];
  weather: WeatherId | null;
  /** The zone kinds its levels may mark out. */
  zones: readonly ZoneKind[];
  /** The level check asks for landmarks along the route. */
  landmarks: boolean;
  /** Flower tiles (`,`) are allowed. */
  flowers: boolean;
}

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
  /** Hazard and shelter areas; only kinds the biome allows. */
  zones?: ZoneDef[];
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
  /** What stands on G. */
  goal: ModelName;
  /** G is a cage holding the beloved; otherwise it shines a beam. */
  caged: boolean;
  /** Trees and rocks on the edges all face one way, like a wall; otherwise each is turned at random. */
  aligned: boolean;
  /** Frames of the decals sheet that suit the ground; null takes them all. */
  decals: readonly number[] | null;
}
