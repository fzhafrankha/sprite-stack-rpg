/** Side of the square physics body at a character's feet, in pixels. Changes collision and pathfinding. */
export const BODY_SIZE = 10;

/** Presentation tuning only: no value in FEEL changes who wins a fight. */
export const FEEL = {
  swingMs: 180,
  swingArcRad: (Math.PI * 2) / 3,
  /** Angle between the facing direction and the sword at rest. */
  swordRestRad: 0.6,
  /** Hand position: sideways from the feet and above the ground. */
  handSide: 5,
  handHeight: 7,
  /** Distance from the grip to the centre of the sword model. */
  gripOffset: 4.5,
  /** Walking: ground covered per pose, and the rise of the passing (standing) pose. */
  walkPosePx: 6,
  bobPx: 1,
  /** A walker stays walking this long without ground gained: physics may skip a display frame. */
  walkHoldMs: 100,
  /** Half period of the windup blink. Kept near 3 Hz on purpose. */
  blinkMs: 170,
  windupTint: 0xff5a4f,
  dashAlpha: 0.55,
  shakeMs: 120,
  shakeIntensity: 0.008,
  /** Solid white silhouette on whoever was hit. */
  hitFlashMs: 90,
  /** The single hop of a hit sprite. */
  hopPx: 4,
  hopMs: 150,
  /**
   * A killed enemy: a gravestone falls dropPx onto it in fallMs and crushes it, stays holdMs and
   * fades over fadeMs. The win screen waits seenMs after the impact. halfPx is half the width of
   * ground the stone needs clear of walls. The screen flash starts at flashAlpha, gone in flashMs.
   * The lightning lasts boltMs with a dark gap between its two strokes; the thrown earth, dirtMs,
   * starting dirtY below the stone's spot. shadow is the ground shadow at the moment of impact.
   */
  death: {
    fallMs: 280,
    holdMs: 620,
    fadeMs: 300,
    dropPx: 90,
    seenMs: 500,
    halfPx: 7,
    flashMs: 120,
    flashAlpha: 0.35,
    shakeMs: 160,
    shakeIntensity: 0.012,
    boltMs: 340,
    boltGapMs: [100, 150],
    dirtMs: 900,
    dirtY: 3,
    shadow: { w: 22, h: 11, alpha: 0.5 },
  },
  /** Thrown stones and orbs are drawn this far above their ground point. */
  shotLift: 8,
  /** A warned area: red outline and a faint fill, with a stronger one growing as the hit gets closer. */
  hazard: { color: 0xff5a4f, baseAlpha: 0.2, fillAlpha: 0.5, lineAlpha: 0.9 },
  /** The roar of a boss changing phase, and the fall of a boss: camera shake. */
  phaseShake: { ms: 400, intensity: 0.014 },
  bossDeathShake: { ms: 700, intensity: 0.02 },
  /** A boss between phases is drawn this faint, steadily: it cannot be hurt. */
  invulnerableAlpha: 0.6,
  /** An enemy's tint while it burns, is poisoned or is slowed. */
  ailmentTint: { burn: 0xff9a5a, poison: 0x9be870, slow: 0x8ad8ff },
  /** The fire ring is this many flames on the skill's radius. */
  fireRingFlames: 6,
  /** Rings round the hero: one round the body while the shield blocks, one at the feet while the tonic lasts. */
  shieldRing: { radius: 12, lift: 8, color: 0xffcd75 },
  tonicRing: { w: 18, h: 9, color: 0xef7d57 },
  /** Damage numbers: lifetime, distance risen and starting height above the feet. */
  numberMs: 600,
  numberRisePx: 10,
  numberLift: 26,
  /** A number shown within this time and distance of another is drawn that distance higher. */
  numberStackMs: 150,
  numberStackPx: 11,
  /** Enemy health bar: size and height above the feet. */
  barW: 14,
  barH: 2,
  barLift: 21,
} as const;

/**
 * The biome weather, in screen pixels and pixels per second. maxParticles caps the images of one level
 * (cheap on a phone); reducedParticles stand still when reducedMotion is on. frame: of the `weather` sheet.
 * gust: snow only, streaks crossing for `ms` at the end of every everyMs.
 */
export const WEATHER = {
  maxParticles: 40,
  reducedParticles: 8,
  margin: 8,
  kinds: {
    spores: { frame: 1, count: 22, vx: 5, vy: -5, sway: 7, alpha: 0.6, flicker: false },
    snow: { frame: 0, count: 36, vx: -9, vy: 28, sway: 6, alpha: 0.75, flicker: false },
    embers: { frame: 2, count: 26, vx: 4, vy: -20, sway: 5, alpha: 0.8, flicker: true },
  },
  gust: { frame: 3, count: 4, everyMs: 7000, ms: 2000, vx: 300 },
} as const;
