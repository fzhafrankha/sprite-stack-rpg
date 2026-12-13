import type { FxName } from "../fx/FxManager";
import type { ModelName } from "../stack/models";
import type { SkillId } from "../types/shared";
/**
 * How a sword looks in play, by its model. grip: from the hand to the centre of the model. hit, double: the
 * effect where a blow lands, and where its second strike does. palette (7 steps, dark to white) and sparks (4)
 * colour the swing's trail.
 */
export interface SwordLook {
  grip: number;
  hit: FxName;
  double?: FxName;
  palette: readonly string[];
  sparks: readonly string[];
}

const SWORD_LOOKS: Partial<Record<ModelName, SwordLook>> = {
  sword: { grip: 4.5, hit: "hitSteel", palette: ["#333c57", "#566c86", "#7d8fab", "#9fb0c8", "#c0cbdc", "#e8ecf4", "#ffffff"], sparks: ["#ffffff", "#e8ecf4", "#c0cbdc", "#8b9bb4"] },
  swordThorn: { grip: 4.5, hit: "hitThorn", double: "burstThorn", palette: ["#143d22", "#2f6b3a", "#4c9a3f", "#73bf45", "#a7d65a", "#d8f59a", "#f4ffe0"], sparks: ["#e4ffb0", "#a7d65a", "#4c9a3f", "#2f6b3a"] },
  swordKings: { grip: 6, hit: "hitGold", palette: ["#6b4a12", "#9c7420", "#c9a23a", "#f2c14e", "#ffe066", "#fff4c2", "#ffffff"], sparks: ["#fff4c2", "#ffe066", "#f2c14e", "#c9a23a"] },
  swordEmber: { grip: 4.5, hit: "hitEmber", palette: ["#7a2a18", "#b1421f", "#d95d1f", "#f2801d", "#ff9f3a", "#ffcd75", "#fff4c2"], sparks: ["#fff3a6", "#ffcd75", "#ef7d57", "#b13e53"] },
  swordFrost: { grip: 4.5, hit: "hitFrost", palette: ["#2a6fb0", "#4a9ad4", "#7ec3ea", "#a6e4ff", "#c8f0ff", "#e6f9ff", "#ffffff"], sparks: ["#ffffff", "#dcfbff", "#a6ecff", "#62c8f4"] },
  swordVenom: { grip: 4.5, hit: "hitVenom", palette: ["#3a1f5c", "#5a2d86", "#7a3fb0", "#b57bee", "#8cc152", "#c6ec7a", "#f4ffe0"], sparks: ["#e4ffb0", "#a7d65a", "#b57bee", "#7a3fb0"] },
};

/** One picture of a skill cast, drawn by pixelfx. */
export interface ShowLayer {
  fx: FxName;
  delayMs?: number;
  /** The skill tiers (0..3) it shows at. */
  from?: number;
  to?: number;
  /** At the first enemy struck instead of on the hero. */
  atStrike?: boolean;
  follow?: boolean;
  /** Lasts as long as the shield blocks, or starts as it runs out. */
  shield?: "during" | "end";
  /** The effect's ground reach as a share of the skill's radius. */
  reach?: number;
  palette?: readonly string[];
  /** Left out with reducedMotion. */
  extra?: boolean;
  /** It strobes: left out with flashes off. */
  flashy?: boolean;
}

/** hit: the burst on each enemy the skill strikes. tint: the colour washed over the screen. */
export interface SkillShowDef {
  layers: readonly ShowLayer[];
  hit?: { fx: FxName; palette: readonly string[] };
  tint: number;
}

/** Dark to white. */
const GOLD = ["#3a2408", "#6b4a12", "#9c7420", "#c9a23a", "#ffcd75", "#ffe9a8", "#fff4c2", "#ffffff"] as const;
const ICE = ["#151a3d", "#212f6b", "#2c58aa", "#3a8bd8", "#62c8f4", "#a6ecff", "#dcfbff", "#ffffff"] as const;
const FIRE = ["#2a0510", "#5c0a1c", "#a3142a", "#e0302c", "#ff7a2a", "#ffc23d", "#fff09a", "#ffffff"] as const;
const VOLT = ["#0d1030", "#1f2470", "#3a3fc0", "#6a5cff", "#62a8ff", "#a6ecff", "#fff6a8", "#ffffff"] as const;

const SKILL_SHOWS: Record<SkillId, SkillShowDef> = {
  spinSlash: {
    layers: [
      { fx: "charge", palette: GOLD, follow: true },
      { fx: "landing", delayMs: 90, to: 1 },
      { fx: "quake", delayMs: 90, from: 2, reach: 1 },
      { fx: "burst", from: 3, palette: GOLD, extra: true },
    ],
    hit: { fx: "crit", palette: GOLD },
    tint: 0xffcd75,
  },
  frostNova: {
    // The nova opens with its own wind-up, a spinning snowflake.
    layers: [
      { fx: "nova", reach: 1 },
      { fx: "flake", delayMs: 200, from: 1, extra: true },
      { fx: "burst", from: 3, palette: ICE, extra: true },
    ],
    hit: { fx: "crit", palette: ICE },
    tint: 0x62c8f4,
  },
  fireRing: {
    layers: [
      { fx: "charge", palette: FIRE, follow: true },
      { fx: "inferno", delayMs: 60, reach: 1 },
      { fx: "burst", delayMs: 60, from: 3, palette: FIRE, extra: true },
    ],
    hit: { fx: "crit", palette: FIRE },
    tint: 0xff7a2a,
  },
  holyShield: {
    layers: [
      { fx: "burst", palette: GOLD },
      { fx: "grace", delayMs: 60, reach: 1, palette: GOLD },
      { fx: "bubble", follow: true, shield: "during" },
      { fx: "feathers", delayMs: 150, from: 1, extra: true },
      { fx: "feathers", from: 2, shield: "end" },
    ],
    tint: 0xffcd75,
  },
  chainLightning: {
    layers: [
      { fx: "charge", palette: VOLT, follow: true },
      { fx: "clap", delayMs: 90, atStrike: true, reach: 0.45, flashy: true },
      { fx: "burst", delayMs: 90, from: 3, atStrike: true, palette: VOLT, extra: true },
    ],
    hit: { fx: "zap", palette: VOLT },
    tint: 0x6a5cff,
  },
};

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
  swordLooks: SWORD_LOOKS,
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
  /** A corpse's puddle, and the ring round a winding enemy that the crypt's darkness cannot hide. */
  puddle: { alpha: 0.7, fadeMs: 600 },
  windupRing: { color: 0xff5a4f, lineAlpha: 0.95 },
  /** A lantern's light above the darkness: a faint still glow this far round the zone's centre. */
  lanternGlow: { color: 0xffcd75, alpha: 0.12, padPx: 10 },
  /** The roar of a boss changing phase, and the fall of a boss: camera shake. */
  phaseShake: { ms: 400, intensity: 0.014 },
  bossDeathShake: { ms: 700, intensity: 0.02 },
  /** A boss between phases is drawn this faint, steadily: it cannot be hurt. */
  invulnerableAlpha: 0.6,
  /** An enemy's tint while it burns, is poisoned or is slowed. */
  ailmentTint: { burn: 0xff9a5a, poison: 0x9be870, slow: 0x8ad8ff },
  /**
   * Skill casts. impacts, shake and tint are by skill tier. calm: the share of the shake and tint left with
   * reducedMotion. coverMs: how long after a cast the windup rings and shots are drawn above the effects.
   */
  skillShow: {
    skills: SKILL_SHOWS,
    impacts: [3, 4, 5, 6],
    shake: { ms: [140, 170, 200, 240], intensity: [0.006, 0.008, 0.01, 0.012] },
    tint: { alpha: [0.16, 0.2, 0.24, 0.28], ms: [260, 300, 340, 400] },
    calm: 0.5,
    /** The pictures' own glow with flashes off. */
    dimLight: 0.25,
    coverMs: 1400,
    /** A soft dark shape behind the hero while an effect is up, so a pale hero stands out from it. */
    backing: { w: 18, h: 26, lift: 10, color: 0x1a1c2c, alpha: 0.55 },
  },
  /** The fire ring is this many flames on the skill's radius, from tier flamesFrom. */
  fireRingFlames: 6,
  flamesFrom: 2,
  /** Chain lightning: shown for ms, a new jag every flickerMs, corners segmentPx apart and up to jagPx aside; lift: above the feet. */
  chain: { ms: 260, msPerTier: 40, widthPerTier: 0.75, flickerMs: 60, segmentPx: 10, jagPx: 6, lift: 8, glow: 0x6a5cff, core: 0xfff6a8 },
  /** Ice spikes: a ring at the Frost Nova's edge, and a few at the feet of a frozen enemy (dx, dy, height share). */
  spikes: {
    novaMs: 450,
    novaCount: 14,
    novaHeight: 13,
    heldHeight: 9,
    halfWidth: 2.5,
    color: 0xa8e4ff,
    edge: 0xffffff,
    heldOffsets: [[-7, 1, 0.8], [6, 2, 1], [1, 4, 0.6]] as const,
  },
  /** How a held enemy is tinted. */
  holdTint: { frozen: 0x6fc4ff, stunned: 0xfff08a },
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
    // Wisps: the small lights among the mist patches (WEATHER.mist).
    mist: { frame: 0, count: 8, vx: 2, vy: -5, sway: 9, alpha: 0.8, flicker: true },
    sandstorm: { frame: 4, count: 30, vx: 40, vy: 6, sway: 3, alpha: 0.7, flicker: false },
  },
  /** The crypt's drifting patches, drawn `scale` times their 64x32. margin: half a patch, so none pops in at an edge. */
  mist: { count: 9, vx: 7, vy: 0, sway: 5, alpha: 0.35, scale: 2, margin: 64 },
  gust: { frame: 3, count: 4, everyMs: 7000, ms: 2000, vx: 300 },
  /**
   * The sandstorm's look (its timing is STORM in config/status): a still heat haze, and chevrons on the upwind edge
   * while it warns and blows (markY: shares of the screen height). grainVx and streakVx are the speeds in a blow.
   */
  storm: { grainVx: 260, streakVx: 340, streakTint: 0xecc98a, markFrame: 5, markScale: 2, markInset: 14, markY: [0.34, 0.44, 0.54], haze: 0xf2a24e, hazeAlpha: 0.1 },
} as const;
