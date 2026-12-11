import { numbers } from "./validate";

/**
 * The level world. fadeAlpha: canopy and trees in front of the hero. cameraLerp: share of the way the
 * camera moves per frame. chestRadiusPx / goalRadiusPx: how close the hero opens a chest or reaches the
 * shrine. arrowMarginPx: gap between the objective arrow and the screen edge.
 */
export const WORLD = { fadeAlpha: 0.35, cameraLerp: 0.12, chestRadiusPx: 14, goalRadiusPx: 12, arrowMarginPx: 14 };
numbers(WORLD, WORLD, "world");
