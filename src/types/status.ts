import type { Rect } from "./level";

/**
 * Lasting effects on the hero. poison and burn hurt over time; slow lowers speed; cold builds up while the
 * hero is out in the peaks and, once full, slows and hurts until a campfire warms it away.
 */
export type StatusId = "poison" | "burn" | "slow" | "cold";

/**
 * Ground areas a level marks out, each telegraphed by its own ground art: a cursed pool poisons, brazier fire
 * burns, an ice patch makes the hero slide, a campfire's ring warms the cold away.
 */
export type ZoneKind = "cursedPool" | "brazierFire" | "icePatch" | "campfire";

/** Weather drawn over a biome's levels: looks only, never a rule. */
export type WeatherId = "spores" | "snow" | "embers";

/** A zone in tiles. */
export interface ZoneDef extends Rect {
  kind: ZoneKind;
}

/** One status as the HUD shows it: always a text label, never colour alone. */
export interface StatusView {
  id: StatusId;
  label: string;
  /** 0..1: cold's build-up, or the share of the effect's time left. */
  level: number;
}
