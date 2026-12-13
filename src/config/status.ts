import { numbers } from "./validate";

/**
 * Grasping hands: each grasp zone is still, then warns for warnMs, then grips for grabMs, at the end of every
 * everyMs; a caught hero is rooted for rootMs and cannot be caught again for immuneMs after. staggerMs sets the
 * zones apart in time.
 */
export const HANDS = { everyMs: 4000, warnMs: 900, grabMs: 500, rootMs: 800, immuneMs: 1500, staggerMs: 1300 };
numbers(HANDS, HANDS, "hands");

/**
 * Status and zone numbers.
 * poison / burn: how long one dose lasts, how often it ticks and what a tick deals. slow: how long and how much
 * of the hero's speed is left. cold: share of the meter gained per second outside a campfire's ring and lost
 * per second inside it; at a full meter the hero moves at speedMul and takes damage every tickMs.
 * heat: the cold meter's twin in the desert, drained by an oasis or shade.
 * quicksand: the hero's speed goes from speedMul down to sunkSpeedMul over sinkMs; fully sunk he takes damage
 * every tickMs. Out of it he rises in riseMs. depthPx: how far down the hero is drawn when fully sunk.
 * dark: share of the meter gained per second outside a lantern's light and lost per second inside it; the clear
 * view shrinks from maxRadiusPx towards minRadiusPx, which stays above every ranged reach so no windup is hidden.
 * ice: share of the way to the wanted velocity the hero covers per 60 Hz frame on an ice patch (1 grips as normal).
 */
export const STATUS = {
  poison: { durationMs: 3000, tickMs: 500, damage: 2 },
  burn: { durationMs: 2000, tickMs: 400, damage: 3 },
  slow: { durationMs: 1500, speedMul: 0.6 },
  root: { durationMs: HANDS.rootMs },
  cold: { buildPerSec: 0.04, warmPerSec: 0.5, speedMul: 0.7, tickMs: 1000, damage: 2 },
  heat: { buildPerSec: 0.035, coolPerSec: 0.4, speedMul: 0.75, tickMs: 1000, damage: 3 },
  quicksand: { speedMul: 0.55, sunkSpeedMul: 0.35, sinkMs: 1800, riseMs: 600, tickMs: 800, damage: 4, depthPx: 6 },
  dark: { buildPerSec: 0.08, liftPerSec: 0.5, minRadiusPx: 112, maxRadiusPx: 240 },
  ice: { grip: 0.08 },
};
for (const [id, def] of Object.entries(STATUS)) numbers(def, def, `status.${id}`);

/**
 * Sandstorm gusts: calm, then warnMs of warning, then blowMs of pushing the hero at pushPxPerSec, at the end
 * of every everyMs. The direction swaps each gust. holdPx: the wind stops this far short of quicksand, more
 * than the hero can drift in one slow frame.
 */
export const STORM = { everyMs: 11_000, warnMs: 1200, blowMs: 2200, pushPxPerSec: 38, holdPx: 3 };
numbers(STORM, STORM, "storm");

/**
 * Statuses on enemies, left by a sword or a skill for the time the source gives.
 * burn / poison: tick rhythm and damage per tick. slow: share of the enemy's speed left.
 * boss: a boss is never slowed below this share, and no burn, poison or slow lasts longer on him.
 */
export const ENEMY_STATUS = {
  burn: { tickMs: 500, damage: 4 },
  poison: { tickMs: 700, damage: 3 },
  slow: { speedMul: 0.6 },
  /** holdMaxMs: a freeze or stun on a boss, far under any skill cooldown, so it cannot be locked. */
  boss: { slowSpeedMul: 0.85, ailmentMaxMs: 2000, holdMaxMs: 400 },
};
for (const [id, def] of Object.entries(ENEMY_STATUS)) numbers(def, def, `enemyStatus.${id}`);
