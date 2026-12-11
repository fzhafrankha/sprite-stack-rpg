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
