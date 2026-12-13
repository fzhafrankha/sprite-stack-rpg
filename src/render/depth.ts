/** Draw order bands. Actors and stacked props sort between SHADOW and CANOPY by their ground y. */
export const DEPTH = {
  /** Parallax layers, scroll factors 0.05 / 0.2 / 0.45. */
  BACKDROP: -1000,
  /** Grass, paths, trails and deep forest, baked into 512 px chunks. */
  GROUND: -100,
  DECAL: -90,
  /** Cliff faces hanging into the chasm. */
  CLIFF: -80,
  SHADOW: -1,
  CANOPY: 10_000,
  /** The crypt's darkness. Mist stays below it; everything that warns of harm goes to TELEGRAPH, above it. */
  DARK: 15_000,
  TELEGRAPH: 15_001,
  /** Arrows, numbers, bars. */
  OVERLAY: 20_000,
} as const;
