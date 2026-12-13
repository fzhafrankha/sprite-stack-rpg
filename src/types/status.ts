import type { Rect } from "./level";

/**
 * Lasting effects on the hero. poison and burn hurt over time; slow lowers speed; cold builds up while the
 * hero is out in the peaks and, once full, slows and hurts until a campfire warms it away. heat does the same
 * in the desert until an oasis or shade cools it.
 * dark builds up in the crypt and only narrows the view; a lantern's light lifts it.
 * root holds the hero where he stands (grasping hands).
 */
export type StatusId = "poison" | "burn" | "slow" | "cold" | "heat" | "dark" | "root";

/**
 * Ground areas a level marks out, each telegraphed by its own ground art: a cursed pool poisons, brazier fire
 * burns, an ice patch makes the hero slide, a campfire's ring warms the cold away, quicksand slows and sinks,
 * an oasis or a patch of shade cools the heat, grasping hands briefly root, a lantern's light lifts the dark.
 */
export type ZoneKind = "cursedPool" | "brazierFire" | "icePatch" | "campfire" | "quicksand" | "oasis" | "shade" | "grasp" | "lantern";

/**
 * Weather drawn over a biome's levels. Looks only, except the sandstorm: its gusts also push the hero, on the
 * timing of game/storm.ts.
 */
export type WeatherId = "spores" | "snow" | "embers" | "sandstorm" | "mist";

/** A zone in tiles. */
export interface ZoneDef extends Rect {
  kind: ZoneKind;
}

/** One status as the HUD shows it: always a text label, never colour alone. */
export interface StatusView {
  id: StatusId;
  label: string;
  /** 0..1: cold's or heat's build-up, or the share of the effect's time left. */
  level: number;
}
