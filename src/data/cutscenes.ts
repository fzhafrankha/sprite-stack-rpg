import type { ModelName } from "../stack/models";
import type { CutsceneId } from "../types/flow";
import type { BiomeId } from "../types/level";

/** A point on an actor's path. Between two keys everything moves in a straight line. */
export interface CutKey {
  /** Milliseconds from the start. */
  t: number;
  x: number;
  y: number;
  /** Radians, 0 faces east and PI / 2 faces the viewer. Not wrapped, so a spin is several turns. */
  facing: number;
  /** Height above the ground; negative sinks. 0 when left out. */
  z?: number;
  /** Opacity 0..1; 1 when left out. */
  a?: number;
}

/** Hidden before its first key, and holds its last key once the path ends. */
export interface CutActor {
  model: ModelName;
  /** Multiplies the model's colours, so a dark value makes a silhouette. */
  tint?: number;
  /** Fixed draw depth, for something walked on; left out, the actor sorts by its ground y. */
  depth?: number;
  keys: CutKey[];
}

export interface CutsceneDef {
  id: CutsceneId;
  biome: BiomeId;
  durationMs: number;
  /** How far the backdrop drifts over the whole scene, in pixels (the camera follows the action). */
  pan: number;
  actors: CutActor[];
  /** A chasm cut into the ground strip from `x`, and the planks that bridge it, left to right. */
  gorge?: { x: number; w: number; planks: Pick<CutActor, "keys">[] };
  /** When a single white flash goes off. */
  flashAt?: number;
  /** Black from `from` until `to`, lifting over the last `darkFadeMs`: what happens under it is never seen. */
  dark?: { from: number; to: number };
  /** The caption shown from `t` until the next one. */
  captions: { t: number; text: string }[];
}

/** Presentation values of every scene. */
export const CUTSCENE = {
  /** Skip is ignored this long after a scene starts, so a button mashed in the fight does not skip it. */
  skipGraceMs: 250,
  fadeInMs: 400,
  flashMs: 150,
  flashColor: 0xffffff,
  flashAlpha: 0.7,
  darkColor: 0x000000,
  darkFadeMs: 500,
  /** Top of the ground strip, in screen pixels. */
  groundY: 176,
  /** A walker is standing still when it moves less than this many pixels in `moveWindowMs`. */
  moveWindowMs: 80,
  moveEpsilonPx: 0.2,
  /** Distance covered by one walking pose. */
  posePx: 4,
  /** Width of one bridge plank: a ground tile. */
  plankPx: 16,
  gorgeDark: 0x1a1423,
  gorgeEdge: 0x6b3f2a,
  gorgeEdgePx: 3,
} as const;

const E = 0;
const W = Math.PI;
const S = Math.PI / 2;
const TURN = Math.PI * 2;

/** `[t, x, y, facing, z?, a?]` rows, as a key list. */
type Row = [t: number, x: number, y: number, facing: number, z?: number, a?: number];
const keys = (...rows: Row[]): CutKey[] => rows.map(([t, x, y, facing, z, a]) => ({ t, x, y, facing, z, a }));
/** An actor that stays put. */
const prop = (model: ModelName, x: number, y: number, facing = S): CutActor => ({ model, keys: keys([0, x, y, facing]) });
/** A row of trees behind the walkers, so it never hides the story. */
const treeLine = (xs: number[], y: number): CutActor[] =>
  xs.map((x, i) => prop(i % 2 ? "treePine" : "treeOak", x, y));

/** The girls' ribbons, left lying on the ground: faded in between `from` and `to`. */
const ribbons = (xs: [number, number], y: number, from: number, to: number): CutActor[] =>
  (["ribbonElder", "ribbonYounger"] as const).map((model, i) => ({ model, keys: keys([from, xs[i]!, y, S, 0, 0], [to, xs[i]!, y, S]) }));

/** Every scene, authored in screen pixels (480 x 270). Walkers stand on y 196..206. */
export const CUTSCENES: Record<CutsceneId, CutsceneDef> = {
  opening: {
    id: "opening",
    biome: "cursedForest",
    durationMs: 13_500,
    pan: 0,
    flashAt: 4450,
    dark: { from: 4600, to: 6200 },
    actors: [
      ...treeLine([30, 70, 410, 450], 186),
      prop("campfire", 190, 192),
      // The family at the fire. Under the dark the girls are gone and the knight is on his knees.
      { model: "knight", keys: keys([0, 140, 200, E], [4700, 140, 200, E], [4701, 140, 200, E, 0, 0], [9800, 182, 204, E, 0, 0], [9801, 182, 204, E], [11_200, 182, 204, E], [13_500, 330, 204, E]) },
      { model: "knightKneel", keys: keys([4700, 182, 204, E, 0, 0], [4701, 182, 204, E], [9800, 182, 204, E], [9801, 182, 204, E, 0, 0]) },
      { model: "daughterElder", keys: keys([0, 168, 208, E], [1400, 196, 208, E], [1700, 196, 208, W], [3000, 172, 208, W], [3200, 172, 208, E], [4700, 172, 208, E], [4701, 172, 208, E, 0, 0]) },
      { model: "daughterYounger", keys: keys([0, 222, 210, W], [900, 204, 210, W], [1200, 204, 210, E], [2500, 226, 210, E], [4700, 226, 210, E], [4701, 226, 210, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 246, 200, W], [3200, 246, 200, W], [3500, 246, 200, E], [4700, 246, 200, E], [4701, 356, 199, W, 10], [7400, 356, 199, W, 10], [9800, 556, 199, W, 10]) },
      // They are still well short of the family when the screen cuts out.
      { model: "runner", keys: keys([3000, 520, 198, W], [4600, 310, 198, W], [4700, 310, 198, W], [4701, 310, 198, W, 0, 0]) },
      { model: "runner", keys: keys([3200, 520, 210, W], [4600, 330, 210, W], [4700, 330, 210, W], [4701, 330, 210, W, 0, 0]) },
      { model: "brute", keys: keys([3000, 540, 200, W], [4600, 380, 200, W], [4700, 380, 200, W], [4701, 340, 200, E], [7400, 340, 200, E], [9800, 540, 200, E]) },
      ...ribbons([170, 214], 212, 4700, 4701),
    ],
    captions: [
      { t: 0, text: "A quiet holiday: the knight, his wife and their two daughters." },
      { t: 3000, text: "Monsters burst from the trees." },
      { t: 5000, text: "His daughters will never come home." },
      { t: 7400, text: "The monsters carry his wife away." },
      { t: 9800, text: "He swears to save her, and to cut down all who stand in his way." },
    ],
  },
  kidnap1: {
    id: "kidnap1",
    biome: "cursedForest",
    durationMs: 5000,
    pan: 40,
    actors: [
      ...treeLine([350, 380, 410, 440], 186),
      { model: "runner", keys: keys([0, 190, 196, E], [3400, 400, 196, E], [3800, 420, 196, E, 0, 0]) },
      { model: "runner", keys: keys([0, 190, 208, E], [3400, 400, 208, E], [3800, 420, 208, E, 0, 0]) },
      // Dragged backwards, reaching for the knight.
      { model: "beloved", keys: keys([0, 214, 202, W], [3400, 424, 202, W], [3800, 444, 202, W, 0, 0]) },
      { model: "knight", keys: keys([2400, -20, 202, E], [4600, 150, 202, E]) },
    ],
    captions: [
      { t: 0, text: "Two runners drag his wife into the deep forest." },
      { t: 2000, text: "She reaches back for him." },
      { t: 3600, text: "The knight follows, sword in hand." },
    ],
  },
  kidnap2: {
    id: "kidnap2",
    biome: "cursedForest",
    durationMs: 5200,
    pan: 50,
    actors: [
      prop("treePine", 60, 188),
      prop("totem", 420, 186),
      { model: "brute", keys: keys([0, 150, 202, E], [4000, 440, 202, E], [4600, 470, 202, E, 0, 0]) },
      { model: "cage", keys: keys([0, 112, 202, E], [4000, 402, 202, E], [4600, 432, 202, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 112, 201, E], [4000, 402, 201, E], [4600, 432, 201, E, 0, 0]) },
      { model: "knight", keys: keys([2800, -20, 206, E], [5000, 200, 206, E]) },
    ],
    captions: [
      { t: 0, text: "A brute hauls a cage on wheels through the trees." },
      { t: 2200, text: "Inside, his wife calls his name." },
      { t: 3800, text: "He swore to save her. He runs on." },
    ],
  },
  kidnap3: {
    id: "kidnap3",
    biome: "cursedForest",
    durationMs: 5600,
    pan: 20,
    gorge: {
      x: 240,
      w: 80,
      // They give way one after another once the two are across.
      planks: [248, 264, 280, 296, 312].map((x, i) => ({
        keys: keys([0, x, 200, E], [2900 + i * 250, x, 200, E], [3500 + i * 250, x, 200, E, -40, 0]),
      })),
    },
    actors: [
      { model: "slinger", keys: keys([0, 110, 196, E], [2800, 430, 196, E], [3300, 450, 196, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 90, 198, E], [2800, 410, 198, E], [3300, 430, 198, E, 0, 0]) },
      { model: "knight", keys: keys([3400, -20, 200, E], [4600, 120, 200, E]) },
    ],
    captions: [
      { t: 0, text: "A slinger marches his wife over a rickety bridge." },
      { t: 2600, text: "Behind them, the planks crash into the gorge." },
      { t: 4200, text: "His vow holds: he will find another way." },
    ],
  },
  peaksKidnap1: {
    id: "peaksKidnap1",
    biome: "frozenPeaks",
    durationMs: 5000,
    pan: 40,
    actors: [
      ...[350, 395, 440].map((x, i) => prop(i % 2 ? "treeBare" : "treeSnow", x, 186)),
      { model: "frostImp", keys: keys([0, 190, 196, E], [3400, 400, 196, E], [3800, 420, 196, E, 0, 0]) },
      { model: "frostImp", keys: keys([0, 190, 208, E], [3400, 400, 208, E], [3800, 420, 208, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 214, 202, W], [3400, 424, 202, W], [3800, 444, 202, W, 0, 0]) },
      { model: "knight", keys: keys([2400, -20, 202, E], [4600, 150, 202, E]) },
    ],
    captions: [
      { t: 0, text: "Two frost imps drag his wife across the ice." },
      { t: 2000, text: "She digs in her heels and reaches back." },
      { t: 3600, text: "The knight follows their tracks." },
    ],
  },
  peaksKidnap2: {
    id: "peaksKidnap2",
    biome: "frozenPeaks",
    durationMs: 5200,
    pan: 50,
    actors: [
      prop("cairn", 60, 188),
      prop("iceBoulder", 420, 186),
      { model: "yeti", keys: keys([0, 150, 202, E], [4000, 440, 202, E], [4600, 470, 202, E, 0, 0]) },
      { model: "cage", keys: keys([0, 112, 202, E], [4000, 402, 202, E], [4600, 432, 202, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 112, 201, E], [4000, 402, 201, E], [4600, 432, 201, E, 0, 0]) },
      { model: "snowWolf", keys: keys([0, 190, 210, E], [4000, 480, 210, E], [4600, 510, 210, E, 0, 0]) },
      { model: "knight", keys: keys([2800, -20, 206, E], [5000, 200, 206, E]) },
    ],
    captions: [
      { t: 0, text: "A yeti hauls his wife up the pass in a cage." },
      { t: 2200, text: "A wolf guards the way behind them." },
      { t: 3800, text: "He has lost too much to turn back." },
    ],
  },
  peaksKidnap3: {
    id: "peaksKidnap3",
    biome: "frozenPeaks",
    durationMs: 5600,
    pan: 20,
    gorge: {
      x: 240,
      w: 80,
      planks: [248, 264, 280, 296, 312].map((x, i) => ({
        keys: keys([0, x, 200, E], [2900 + i * 250, x, 200, E], [3500 + i * 250, x, 200, E, -40, 0]),
      })),
    },
    actors: [
      { model: "iceShaman", keys: keys([0, 110, 196, E], [2800, 430, 196, E], [3300, 450, 196, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 90, 198, E], [2800, 410, 198, E], [3300, 430, 198, E, 0, 0]) },
      { model: "knight", keys: keys([3400, -20, 200, E], [4600, 120, 200, E]) },
    ],
    captions: [
      { t: 0, text: "An ice shaman marches his wife over a frozen bridge." },
      { t: 2600, text: "Behind them, the ice breaks into the chasm." },
      { t: 4200, text: "The knight must find another way." },
    ],
  },
  desertKidnap1: {
    id: "desertKidnap1",
    biome: "scorchedDesert",
    durationMs: 5000,
    pan: 40,
    actors: [
      prop("cactus", 395, 186),
      prop("sandRock", 70, 188),
      { model: "sandRaider", keys: keys([0, 190, 196, E], [3400, 400, 196, E], [3800, 420, 196, E, 0, 0]) },
      { model: "sandRaider", keys: keys([0, 190, 208, E], [3400, 400, 208, E], [3800, 420, 208, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 214, 202, W], [3400, 424, 202, W], [3800, 444, 202, W, 0, 0]) },
      { model: "knight", keys: keys([2400, -20, 202, E], [4600, 150, 202, E]) },
    ],
    captions: [
      { t: 0, text: "Sand raiders drag his wife across the dunes." },
      { t: 2000, text: "She calls to him through the heat." },
      { t: 3600, text: "The knight follows their tracks." },
    ],
  },
  desertKidnap2: {
    id: "desertKidnap2",
    biome: "scorchedDesert",
    durationMs: 5200,
    pan: 50,
    actors: [
      prop("well", 70, 188),
      prop("palm", 40, 186),
      prop("obelisk", 420, 186),
      { model: "mummy", keys: keys([0, 150, 202, E], [4000, 440, 202, E], [4600, 470, 202, E, 0, 0]) },
      { model: "cage", keys: keys([0, 112, 202, E], [4000, 402, 202, E], [4600, 432, 202, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 112, 201, E], [4000, 402, 201, E], [4600, 432, 201, E, 0, 0]) },
      { model: "knight", keys: keys([2800, -20, 206, E], [5000, 200, 206, E]) },
    ],
    captions: [
      { t: 0, text: "A mummy hauls her cage past a dry well." },
      { t: 2200, text: "He has not drunk since morning. He does not stop." },
      { t: 3800, text: "The cage goes on, and so does he." },
    ],
  },
  desertKidnap3: {
    id: "desertKidnap3",
    biome: "scorchedDesert",
    durationMs: 5600,
    pan: 20,
    actors: [
      prop("cactus", 60, 188),
      prop("sandRock", 430, 188),
      // Into the storm: they thin out as the sand closes round them.
      { model: "dustMage", keys: keys([0, 200, 196, E], [2000, 330, 196, E], [3200, 410, 196, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 176, 198, E], [2000, 306, 198, E], [3200, 386, 198, E, 0, 0]) },
      { model: "scorpion", keys: keys([0, 130, 208, E], [2000, 260, 208, E], [2600, 260, 208, W], [5600, 230, 208, W]) },
      { model: "knight", keys: keys([2400, -20, 202, E], [4800, 150, 202, E]) },
    ],
    captions: [
      { t: 0, text: "A dust mage leads her into the storm." },
      { t: 2600, text: "The sand closes behind them." },
      { t: 4200, text: "The knight walks in after her." },
    ],
  },
  toPeaks: {
    id: "toPeaks",
    biome: "cursedForest",
    durationMs: 6000,
    pan: 0,
    actors: [
      ...treeLine([40, 440], 188),
      { model: "knight", keys: keys([0, 150, 202, E], [4300, 150, 202, E], [5500, 260, 202, E]) },
      { model: "goblinKing", keys: keys([0, 240, 200, W], [1000, 240, 200, W], [1700, 240, 200, W + TURN * 2, 8], [2500, 240, 200, W + TURN * 3, 0, 0]) },
      // Swept off her feet and carried away.
      { model: "beloved", keys: keys([1800, 330, 202, W], [3900, 330, 202, W], [4200, 340, 202, W, 12], [5500, 560, 202, W, 20]) },
      // The Lord is only a shadow: a dark silhouette striding in from the right.
      {
        model: "monsterLord",
        tint: 0x1a1c2c,
        keys: keys([2400, 540, 198, W, 0, 0], [2800, 520, 198, W], [3900, 350, 198, W], [4200, 350, 198, E], [5500, 575, 198, E]),
      },
    ],
    captions: [
      { t: 0, text: "The Goblin King falls." },
      { t: 2600, text: "But a greater shadow stands over the forest." },
      { t: 4100, text: "The Monster Lord carries his wife off to the frozen peaks." },
    ],
  },
  toDesert: {
    id: "toDesert",
    biome: "frozenPeaks",
    durationMs: 6000,
    pan: 30,
    actors: [
      prop("treeSnow", 40, 188),
      prop("treeBare", 96, 186),
      prop("cairn", 440, 188),
      // The Giant topples and sinks into the snow.
      { model: "frostGiant", keys: keys([0, 230, 200, W], [800, 230, 200, W], [1300, 230, 200, W, 10], [2200, 230, 200, W, -30, 0]) },
      // This time the Lord shows himself, and her cage is waiting.
      { model: "monsterLord", keys: keys([0, 420, 198, W], [3200, 420, 198, W], [3400, 420, 198, E], [5600, 590, 198, E]) },
      { model: "cage", keys: keys([0, 360, 202, E], [3400, 360, 202, E], [5600, 530, 202, E]) },
      { model: "beloved", keys: keys([0, 360, 201, W], [3400, 360, 201, W], [5600, 530, 201, W]) },
      { model: "knight", keys: keys([0, 130, 202, E], [3600, 130, 202, E], [6000, 330, 202, E]) },
    ],
    captions: [
      { t: 0, text: "The Frost Giant falls." },
      { t: 2200, text: "The Monster Lord has his wife locked in an iron cage." },
      { t: 4000, text: "He hauls it out into the burning desert." },
    ],
  },
  cryptKidnap1: {
    id: "cryptKidnap1",
    biome: "sunkenCrypt",
    durationMs: 5200,
    pan: 20,
    actors: [
      prop("tombstone", 60, 188),
      prop("tombstone", 330, 186),
      prop("tombstone", 424, 188),
      prop("deadTree", 462, 184),
      // Down between the graves: all three sink out of sight.
      { model: "skeleton", keys: keys([0, 190, 196, E], [2400, 370, 196, E], [3400, 376, 196, E, -26, 0]) },
      { model: "skeleton", keys: keys([0, 130, 210, E], [2600, 350, 208, E], [3600, 358, 208, E, -26, 0]) },
      { model: "beloved", keys: keys([0, 164, 202, E], [2500, 360, 202, E], [3500, 368, 202, E, -26, 0]) },
      { model: "knight", keys: keys([2200, -20, 202, E], [5200, 240, 202, E]) },
    ],
    captions: [
      { t: 0, text: "Skeletons drag her between the graves." },
      { t: 2600, text: "The earth takes her down." },
      { t: 3900, text: "The knight goes after her." },
    ],
  },
  cryptKidnap2: {
    id: "cryptKidnap2",
    biome: "sunkenCrypt",
    durationMs: 5400,
    pan: 40,
    actors: [
      prop("sarcophagus", 120, 188),
      prop("sarcophagus", 300, 186),
      prop("cryptColumn", 430, 184),
      prop("lantern", 214, 190),
      { model: "ghoul", keys: keys([0, 230, 198, E], [900, 290, 198, E, 6], [2400, 470, 198, E], [3000, 500, 198, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 204, 200, E], [900, 264, 200, E, 6], [2400, 444, 200, E], [3000, 474, 200, E, 0, 0]) },
      // He stops at the lantern she passed, then follows its light.
      { model: "knight", keys: keys([1800, -20, 204, E], [3600, 196, 204, E], [4400, 196, 204, E], [5400, 270, 204, E]) },
    ],
    captions: [
      { t: 0, text: "A ghoul hauls her past the open tombs." },
      { t: 2400, text: "Only one lantern still burns." },
      { t: 4200, text: "The knight follows the passage." },
    ],
  },
  cryptKidnap3: {
    id: "cryptKidnap3",
    biome: "sunkenCrypt",
    durationMs: 5600,
    pan: 20,
    actors: [
      prop("angelStatue", 70, 186),
      prop("cryptColumn", 400, 184),
      { model: "beloved", keys: keys([0, 330, 200, E], [2200, 480, 200, E], [2700, 500, 200, E, 0, 0]) },
      { model: "skeleton", keys: keys([0, 356, 202, E], [2200, 506, 202, E], [2700, 526, 202, E, 0, 0]) },
      { model: "boneArcher", keys: keys([0, 360, 196, W]) },
      { model: "boneArrow", keys: keys([2600, 344, 190, W, 8, 1], [3200, 150, 190, W, 8, 1], [3300, 130, 190, W, 0, 0]) },
      { model: "boneArrow", keys: keys([3600, 344, 194, W, 8, 1], [4200, 160, 214, W, 4, 1], [4300, 150, 216, W, 0, 0]) },
      { model: "knight", keys: keys([1200, -20, 204, E], [2800, 110, 204, E], [3200, 126, 214, E], [3800, 150, 196, E], [5600, 290, 198, E]) },
    ],
    captions: [
      { t: 0, text: "A bone archer guards their retreat." },
      { t: 2600, text: "Arrows fly out of the dark." },
      { t: 4200, text: "The knight walks into them." },
    ],
  },
  toCrypt: {
    id: "toCrypt",
    biome: "scorchedDesert",
    durationMs: 6000,
    pan: 30,
    actors: [
      prop("cactus", 40, 188),
      prop("obelisk", 96, 186),
      // The crypt's mouth, waiting at the edge of the sand.
      prop("pillar", 424, 182),
      prop("pillar", 492, 182),
      prop("tombstone", 398, 190),
      prop("lantern", 448, 186),
      // The Tyrant topples and the sand takes him.
      { model: "sandTyrant", keys: keys([0, 230, 200, W], [800, 230, 200, W], [1300, 230, 200, W, 10], [2200, 230, 200, W, -30, 0]) },
      // The Lord takes her down the stair between the pillars.
      { model: "monsterLord", keys: keys([0, 390, 198, W], [2400, 390, 198, W], [2600, 390, 198, E], [4400, 450, 198, E], [5200, 462, 198, E, -28, 0]) },
      { model: "cage", keys: keys([0, 340, 202, E], [2600, 340, 202, E], [4600, 448, 202, E], [5400, 460, 202, E, -28, 0]) },
      { model: "beloved", keys: keys([0, 340, 201, W], [2600, 340, 201, W], [4600, 448, 201, W], [5400, 460, 201, W, -28, 0]) },
      { model: "knight", keys: keys([0, 130, 202, E], [3600, 130, 202, E], [6000, 330, 202, E]) },
    ],
    captions: [
      { t: 0, text: "The Sand Tyrant falls." },
      { t: 2200, text: "The Monster Lord carries her cage into the dark." },
      { t: 4400, text: "Down, into the sunken crypt." },
    ],
  },
  toCastle: {
    id: "toCastle",
    biome: "sunkenCrypt",
    durationMs: 6000,
    pan: 30,
    actors: [
      prop("deadTree", 40, 188),
      prop("angelStatue", 96, 186),
      // The castle gate, waiting at the end of the crypt.
      prop("pillar", 424, 182),
      prop("pillar", 492, 182),
      prop("torch", 440, 184),
      prop("torch", 476, 184),
      // The Lich falls apart, and what it had raised falls with it.
      { model: "boneLich", keys: keys([0, 230, 200, W], [800, 230, 200, W], [1300, 230, 200, W, 10], [2200, 230, 200, W, -30, 0]) },
      { model: "skeleton", keys: keys([0, 188, 194, W], [1400, 188, 194, W], [2400, 188, 194, W, -26, 0]) },
      { model: "skeleton", keys: keys([0, 272, 208, W], [1600, 272, 208, W], [2600, 272, 208, W, -26, 0]) },
      { model: "monsterLord", keys: keys([0, 390, 198, W], [2400, 390, 198, W], [2600, 390, 198, E], [4800, 470, 198, E], [5300, 480, 198, E, 0, 0]) },
      { model: "cage", keys: keys([0, 340, 202, E], [2600, 340, 202, E], [5000, 458, 202, E], [5500, 468, 202, E, 0, 0]) },
      { model: "beloved", keys: keys([0, 340, 201, W], [2600, 340, 201, W], [5000, 458, 201, W], [5500, 468, 201, W, 0, 0]) },
      { model: "knight", keys: keys([0, 130, 202, E], [3600, 130, 202, E], [6000, 330, 202, E]) },
    ],
    captions: [
      { t: 0, text: "The Bone Lich falls." },
      { t: 2200, text: "The Monster Lord carries her cage through his castle gate." },
      { t: 4600, text: "Nothing will stop the knight now." },
    ],
  },
  ending: {
    id: "ending",
    biome: "castle",
    durationMs: 12_000,
    pan: 0,
    actors: [
      prop("pillar", 60, 188),
      prop("pillar", 430, 188),
      prop("torch", 120, 190),
      prop("torch", 370, 190),
      { model: "monsterLord", keys: keys([0, 300, 200, W], [1500, 300, 200, W], [2300, 300, 200, W + TURN * 2, 10], [3200, 300, 200, W + TURN * 3, 0, 0]) },
      { model: "knight", keys: keys([0, -20, 202, E], [1500, 160, 202, E], [5200, 160, 202, E], [6300, 250, 202, E]) },
      { model: "cage", keys: keys([0, 390, 202, S, 0, 1], [3600, 390, 202, S, 0, 1], [4400, 390, 202, S, 6, 0]) },
      { model: "beloved", keys: keys([0, 390, 201, W], [4400, 390, 201, W], [6300, 270, 201, W]) },
      ...ribbons([238, 282], 214, 7600, 8600),
    ],
    captions: [
      { t: 0, text: "The Monster Lord falls." },
      { t: 3400, text: "The cage swings open." },
      { t: 5400, text: "The knight and his wife are together again." },
      { t: 7800, text: "They will always remember their two daughters." },
      { t: 10_600, text: "The end" },
    ],
  },
};

/** What lies over the whole picture at time `t`: nothing, the flash or the dark. */
export function curtainAt(def: CutsceneDef, t: number, settings: { flash: boolean; reducedMotion: boolean }): { color: number; alpha: number } {
  const { dark, flashAt } = def;
  if (dark && t >= dark.from && t < dark.to) {
    return { color: CUTSCENE.darkColor, alpha: settings.reducedMotion ? 1 : Math.min(1, (dark.to - t) / CUTSCENE.darkFadeMs) };
  }
  const flashing = settings.flash && flashAt !== undefined && t >= flashAt && t < flashAt + CUTSCENE.flashMs;
  return { color: CUTSCENE.flashColor, alpha: flashing ? CUTSCENE.flashAlpha : 0 };
}

/** Where an actor sorts among the others. */
export const depthOf = (actor: CutActor, at: { y: number }): number => actor.depth ?? at.y;

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Where an actor is at time `t`; null while it has not appeared yet. */
export function actorAt(actor: Pick<CutActor, "keys">, t: number): { x: number; y: number; facing: number; z: number; a: number } | null {
  const { keys: ks } = actor;
  const first = ks[0]!;
  if (t < first.t) return null;
  const last = ks[ks.length - 1]!;
  const after = ks.findIndex((k) => k.t > t);
  const [from, to] = after < 0 ? [last, last] : [ks[after - 1]!, ks[after]!];
  const k = to.t > from.t ? (t - from.t) / (to.t - from.t) : 1;
  return {
    x: lerp(from.x, to.x, k),
    y: lerp(from.y, to.y, k),
    facing: lerp(from.facing, to.facing, k),
    z: lerp(from.z ?? 0, to.z ?? 0, k),
    a: lerp(from.a ?? 1, to.a ?? 1, k),
  };
}

/** Pixels the actor has walked along its path by time `t`. */
export function walkedAt(actor: CutActor, t: number): number {
  let sum = 0;
  for (let i = 1; i < actor.keys.length; i++) {
    const [from, to] = [actor.keys[i - 1]!, actor.keys[i]!];
    if (t <= from.t) break;
    const k = to.t > from.t ? Math.min(1, (t - from.t) / (to.t - from.t)) : 1;
    sum += Math.hypot(to.x - from.x, to.y - from.y) * k;
  }
  return sum;
}

/** The caption for time `t`; empty before the first one. */
export function captionAt(def: CutsceneDef, t: number): string {
  let text = "";
  for (const caption of def.captions) if (caption.t <= t) text = caption.text;
  return text;
}

/** Runs a scene's clock. `done` fires exactly once: at the end, or at the first skip, whichever comes first. */
export class CutscenePlayer {
  private elapsed = 0;
  private over = false;

  constructor(
    readonly def: CutsceneDef,
    private readonly done: () => void,
  ) {}

  get timeMs(): number {
    return this.elapsed;
  }

  get finished(): boolean {
    return this.over;
  }

  update(dtMs: number): void {
    if (this.over) return;
    this.elapsed = Math.min(this.def.durationMs, this.elapsed + dtMs);
    if (this.elapsed >= this.def.durationMs) this.finish();
  }

  /** Ignored during the first moments of the scene. */
  skip(): void {
    if (this.elapsed >= CUTSCENE.skipGraceMs) this.finish();
  }

  private finish(): void {
    if (this.over) return;
    this.over = true;
    this.done();
  }
}
