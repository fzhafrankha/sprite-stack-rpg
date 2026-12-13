import { numbers } from "./validate";

/**
 * Status and zone numbers. Placeholders until the combat stream tunes them.
 * poison / burn: how long one dose lasts, how often it ticks and what a tick deals. slow: how long and how much
 * of the hero's speed is left. cold: share of the meter gained per second outside a campfire's ring and lost
 * per second inside it; at a full meter the hero moves at speedMul and takes damage every tickMs.
 * ice: share of the wanted velocity the hero reaches per 60 Hz frame on an ice patch (1 grips as normal).
 */
export const STATUS = {
  poison: { durationMs: 3000, tickMs: 500, damage: 2 },
  burn: { durationMs: 2000, tickMs: 400, damage: 3 },
  slow: { durationMs: 1500, speedMul: 0.6 },
  cold: { buildPerSec: 0.04, warmPerSec: 0.5, speedMul: 0.7, tickMs: 1000, damage: 2 },
  ice: { grip: 0.15 },
};
for (const [id, def] of Object.entries(STATUS)) numbers(def, def, `status.${id}`);
