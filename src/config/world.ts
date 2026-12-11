import { numbers } from "./validate";

/**
 * The level world. fadeAlpha: canopy and trees in front of the hero. fadeMs: time to fade all the way.
 * cameraLerp: share of the way the camera moves per 60 Hz frame when it eases between hero and arena.
 * chestRadiusPx / goalRadiusPx: how close the hero opens a chest or reaches the shrine.
 * arrowMarginPx: gap between the objective arrow and the screen edge.
 * decorChance: share of bare grass tiles that get a decal. gateMs: time a gate takes to rise or sink.
 * parallaxY: share of a backdrop layer's horizontal factor that it also moves vertically.
 * markerColor / markerOutline: the objective marker and its outline. markerBounce: height and bounceMs:
 * period of the bobbing marker. sparkleMs: period of a chest's twinkle. maxBakeBytes: texture memory the
 * baked ground may use (a 96x64 map needs 6.3 MB). variantChance: share of plain tiles that get a variant frame
 * on top of the repeated fill.
 */
export const WORLD = {
  fadeAlpha: 0.35,
  fadeMs: 160,
  cameraLerp: 0.12,
  chestRadiusPx: 14,
  goalRadiusPx: 12,
  arrowMarginPx: 14,
  decorChance: 0.07,
  gateMs: 200,
  parallaxY: 0.25,
  markerColor: 0xffcd75,
  markerOutline: 0x1a1c2c,
  markerBounce: 3,
  bounceMs: 700,
  sparkleMs: 1400,
  maxBakeBytes: 8_388_608,
  variantChance: 0.2,
};
numbers(WORLD, WORLD, "world");
