import type { HeroId, SaveData, SwordId, Tier } from "../types/shared";

export type ShopResult =
  | { ok: true; save: SaveData }
  | { ok: false; reason: "coins" | "full" | "owned" | "max" | "locked" | "order" };

// shortcut: every purchase is refused until the shop stream writes the rules. All are pure and never change `save`.
const LOCKED: ShopResult = { ok: false, reason: "locked" };

export function buyPotion(_save: SaveData): ShopResult {
  return LOCKED;
}

export function buySword(_save: SaveData, _id: SwordId): ShopResult {
  return LOCKED;
}

export function upgradeSword(_save: SaveData, _id: SwordId): ShopResult {
  return LOCKED;
}

export function equipSword(_save: SaveData, _id: SwordId): ShopResult {
  return LOCKED;
}

export function buyArmor(_save: SaveData, _tier: Tier): ShopResult {
  return LOCKED;
}

export function buyHero(_save: SaveData, _id: HeroId): ShopResult {
  return LOCKED;
}

export function selectHero(_save: SaveData, _id: HeroId): ShopResult {
  return LOCKED;
}

export function upgradeSkill(_save: SaveData, _hero: HeroId): ShopResult {
  return LOCKED;
}
