import { ACCESSORIES, type AccessoryDef, ARMOR, ARMORS, HEROES, ITEMS, POTION, PRICES, SKILLS, SWORDS } from "../config/shop";
import { ICON } from "../art/characters";
import type { AccessoryId, ArmorId, HeroId, ItemId, ResistId, SaveData, SkillId, SwordEffect, SwordId, Tier } from "../types/shared";

export type ShopReason = "coins" | "full" | "owned" | "max" | "locked" | "order";
export type ShopResult = { ok: true; save: SaveData } | { ok: false; reason: ShopReason };

const MAX_TIER = 3 as const;
const refuse = (reason: ShopReason): ShopResult => ({ ok: false, reason });

/** Takes `price` coins and applies `change` to a copy; the input is never touched. */
function pay(save: SaveData, price: number, change: (copy: SaveData) => void): ShopResult {
  if (save.coins < price) return refuse("coins");
  const copy = structuredClone(save);
  copy.coins -= price;
  change(copy);
  return { ok: true, save: copy };
}

/** Gear is sold once the level after its `unlockLevel` is open. */
const isOpen = (save: SaveData, unlockLevel: number): boolean => save.progress.unlocked > unlockLevel;
const swordOpen = (save: SaveData, id: SwordId): boolean => isOpen(save, SWORDS[id].unlockLevel);

export function buyPotion(save: SaveData, count = 1): ShopResult {
  if (!Number.isSafeInteger(count) || count < 1 || save.potions + count > POTION.maxCarry) return refuse("full");
  return pay(save, POTION.price * count, (s) => void (s.potions += count));
}

export function buySword(save: SaveData, id: SwordId): ShopResult {
  if (save.swords[id] !== undefined) return refuse("owned");
  if (!swordOpen(save, id)) return refuse("locked");
  return pay(save, SWORDS[id].price, (s) => void (s.swords[id] = 0));
}

export function upgradeSword(save: SaveData, id: SwordId): ShopResult {
  const tier = save.swords[id];
  if (tier === undefined) return refuse("locked");
  if (tier === MAX_TIER) return refuse("max");
  return pay(save, SWORDS[id].upgrade[tier], (s) => void (s.swords[id] = (tier + 1) as Tier));
}

export function equipSword(save: SaveData, id: SwordId): ShopResult {
  if (save.swords[id] === undefined) return refuse("locked");
  if (save.sword === id) return refuse("owned");
  return pay(save, 0, (s) => void (s.sword = id));
}

/** Armor is bought tier by tier: `tier` must be the one after the worn one. */
export function buyArmor(save: SaveData, tier: Tier): ShopResult {
  if (tier <= save.armor) return refuse("owned");
  if (tier > save.armor + 1) return refuse("order");
  // A new tier is worn at once, so the coins never buy protection that sits unused.
  return pay(save, ARMOR.price[tier - 1]!, (s) => {
    s.armor = tier;
    s.wornArmor = null;
  });
}

export function buyHero(save: SaveData, id: HeroId): ShopResult {
  if (save.heroes.includes(id)) return refuse("owned");
  return pay(save, PRICES.heroes[id], (s) => void s.heroes.push(id));
}

export function selectHero(save: SaveData, id: HeroId): ShopResult {
  if (!save.heroes.includes(id)) return refuse("locked");
  if (save.hero === id) return refuse("owned");
  return pay(save, 0, (s) => void (s.hero = id));
}

export function upgradeSkill(save: SaveData, hero: HeroId): ShopResult {
  if (!save.heroes.includes(hero)) return refuse("locked");
  const tier = save.skills[hero];
  if (tier === MAX_TIER) return refuse("max");
  return pay(save, PRICES.skillUpgrade[tier], (s) => void (s.skills[hero] = (tier + 1) as Tier));
}

/** A resistance armor; it is worn at once only through wearArmor. */
export function buyArmorPiece(save: SaveData, id: ArmorId): ShopResult {
  if (save.armors.includes(id)) return refuse("owned");
  if (!isOpen(save, ARMORS[id].unlockLevel)) return refuse("locked");
  return pay(save, ARMORS[id].price, (s) => void s.armors.push(id));
}

/** null wears the tiered armor again. */
export function wearArmor(save: SaveData, id: ArmorId | null): ShopResult {
  if (id !== null && !save.armors.includes(id)) return refuse("locked");
  if (save.wornArmor === id) return refuse("owned");
  return pay(save, 0, (s) => void (s.wornArmor = id));
}

/** Buys `count` of an item up to its carry cap; it fills the item slot when that is empty or used up. */
export function buyItem(save: SaveData, id: ItemId, count = 1): ShopResult {
  const def = ITEMS[id];
  if (!isOpen(save, def.unlockLevel)) return refuse("locked");
  const have = save.items[id] ?? 0;
  if (!Number.isSafeInteger(count) || count < 1 || have + count > def.maxCarry) return refuse("full");
  return pay(save, def.price * count, (s) => {
    s.items[id] = have + count;
    if (s.item === null || (s.items[s.item] ?? 0) < 1) s.item = id;
  });
}

/** Puts a carried item in the item slot. */
export function equipItem(save: SaveData, id: ItemId): ShopResult {
  if ((save.items[id] ?? 0) < 1) return refuse("locked");
  if (save.item === id) return refuse("owned");
  return pay(save, 0, (s) => void (s.item = id));
}

export function buyAccessory(save: SaveData, id: AccessoryId): ShopResult {
  if (save.accessories.includes(id)) return refuse("owned");
  if (!isOpen(save, ACCESSORIES[id].unlockLevel)) return refuse("locked");
  return pay(save, ACCESSORIES[id].price, (s) => void s.accessories.push(id));
}

/** One accessory slot: equipping one takes the other off. */
export function equipAccessory(save: SaveData, id: AccessoryId): ShopResult {
  if (!save.accessories.includes(id)) return refuse("locked");
  if (save.accessory === id) return refuse("owned");
  return pay(save, 0, (s) => void (s.accessory = id));
}

export type ShopTab = "items" | "swords" | "armor" | "accessories" | "heroes";
export const SHOP_TABS: readonly ShopTab[] = ["items", "swords", "armor", "accessories", "heroes"];

/** One button of the shop: what it is, what it costs and, when it cannot be used now, why. */
export interface Offer {
  id: string;
  /** Offers of one good are listed in a row and share icon, name and detail. */
  good: string;
  /** Frame of the icons image. */
  icon: number;
  name: string;
  detail: string;
  /** What the button does, or the state ("Equipped") when the good is already in that use. */
  verb: string;
  /** Coins; 0 when nothing is paid. */
  price: number;
  /** Text shown beside the button when pressing it would be refused; null when it works. */
  blocked: string | null;
  run: (save: SaveData) => ShopResult;
}

/** What the player reads for each id; the HUD reads these too. */
export const NAMES: {
  sword: Record<SwordId, string>;
  hero: Record<HeroId, string>;
  skill: Record<SkillId, string>;
  armor: Record<ArmorId, string>;
  item: Record<ItemId, string>;
  accessory: Record<AccessoryId, string>;
} = {
  sword: { iron: "Iron Sword", thorn: "Thorn Sword", kingsbane: "Kingsbane", ember: "Ember Sword", frost: "Frost Sword", venom: "Venom Sword" },
  hero: { knight: "Knight", warden: "Frost Warden", flameDancer: "Flame Dancer", paladin: "Paladin", stormCaller: "Storm Caller" },
  skill: { spinSlash: "Spin Slash", frostNova: "Frost Nova", fireRing: "Fire Ring", holyShield: "Holy Shield", chainLightning: "Chain Lightning" },
  armor: { coldArmor: "Fur Mantle", poisonArmor: "Herbal Mail", fireArmor: "Ashen Plate" },
  item: { antidote: "Antidote", hotDrink: "Hot Drink", bomb: "Bomb", tonic: "Strength Tonic" },
  accessory: { swiftBoots: "Swift Boots", coinRing: "Coin Ring", iceCleats: "Ice Cleats", warmCharm: "Warm Charm", lifeAmulet: "Life Amulet" },
};

const VERBS: Record<string, string> = { buy: "Buy", equip: "Equip", upgrade: "Upgrade", skill: "Upgrade", pick: "Play as", wear: "Wear", slot: "Put in slot" };

const ordinal = (n: number): string => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
const percent = (mul: number): number => Math.round(Math.abs(1 - mul) * 100);
const seconds = (ms: number): string => `${ms / 1000} s`;

const RESIST_NAMES: Record<ResistId, string> = { cold: "cold", poison: "poison", burn: "burn", heat: "heat" };

const HIT_EFFECTS: Record<SwordEffect["status"], string> = { burn: "Burns", poison: "Poisons", slow: "Slows" };

const SKILL_USES: Record<SkillId, string> = {
  spinSlash: "cuts every monster around you",
  frostNova: "hits, freezes and slows monsters around you. Bosses thaw fast",
  fireRing: "hits and burns monsters around you",
  holyShield: "heals you and blocks hits",
  chainLightning: "strikes the nearest monster, jumps to others close by and stuns them. Bosses recover fast",
};

const ITEM_EFFECTS: Record<ItemId, string> = {
  antidote: "Cures poison and burn.",
  hotDrink: `Clears the cold and keeps you warm for ${seconds(ITEMS.hotDrink.warmMs)}.`,
  bomb: `Deals ${ITEMS.bomb.damage} damage to monsters around you.`,
  tonic: `You deal ${percent(ITEMS.tonic.damageMul)}% more damage for ${seconds(ITEMS.tonic.durationMs)}.`,
};

/** Reads the fields an accessory has, so a new one needs no new text. */
function accessoryDetail(def: AccessoryDef): string {
  const parts = [
    def.speedMul !== undefined && `You move ${percent(def.speedMul)}% faster`,
    def.coinMul !== undefined && `Monsters and chests give ${percent(def.coinMul)}% more coins`,
    def.slideMul !== undefined && (def.slideMul === 0 ? "You do not slide on ice" : `You slide ${percent(def.slideMul)}% less on ice`),
    def.resist !== undefined && `${capital(RESIST_NAMES[def.resist])} is ${percent(def.resistMul ?? 1)}% weaker`,
    def.maxHpBonus !== undefined && `+${def.maxHpBonus} maximum HP`,
  ];
  return `${parts.filter(Boolean).join(". ")}.`;
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** What one tier of a skill does, leaving out what it does not do. */
function skillAt(skill: SkillId, tier: Tier): string {
  const def = SKILLS[skill];
  const parts = [
    def.damage[tier] > 0 && `damage ${def.damage[tier]}`,
    def.jumps > 0 && `jumps to ${def.jumps} more`,
    def.holdMs[tier] > 0 && `${skill === "frostNova" ? "freezes" : "stuns"} ${seconds(def.holdMs[tier])}`,
    def.heal[tier] > 0 && `heals ${def.heal[tier]} HP`,
    def.slowMs[tier] > 0 && `slows ${seconds(def.slowMs[tier])}`,
    def.burnMs[tier] > 0 && `burns ${seconds(def.burnMs[tier])}`,
    def.shieldMs[tier] > 0 && `blocks hits ${seconds(def.shieldMs[tier])}`,
    `ready every ${seconds(def.cooldownMs[tier])}`,
  ];
  return parts.filter(Boolean).join(", ");
}

/** Why a refused action was refused, in words; `owned`, `full` and `locked` read differently per good. */
type Words = { own?: string; locked?: string; full?: string };

const needLevel = (level: number): Words => ({ locked: `Clear level ${level} to unlock` });

type Good = Pick<Offer, "good" | "icon" | "name" | "detail">;

/** The offers of one tab for this save. Built from the rules above, so a button and its refusal never disagree. */
export function shopOffers(save: SaveData, tab: ShopTab): Offer[] {
  /** The first part of `id` picks the button's verb. */
  const make = (good: Good, id: string, price: number, run: (s: SaveData) => ShopResult, words: Words = {}, verb = VERBS[id.split("-")[0]!] ?? "Buy"): Offer => {
    const offer: Offer = { ...good, id, verb, price, run, blocked: null };
    const result = run(save);
    if (result.ok) return offer;
    // Already in that state: the button says so instead of naming an action.
    if (result.reason === "owned") return { ...offer, verb: words.own ?? "Owned", blocked: words.own ?? "Owned", price: 0 };
    const text: Record<Exclude<ShopReason, "owned">, string> = {
      coins: "Not enough coins",
      full: words.full ?? "Full",
      max: "Already at the top level",
      locked: words.locked ?? "Locked",
      order: "Buy the earlier armor first",
    };
    return { ...offer, blocked: text[result.reason] };
  };

  switch (tab) {
    case "items": {
      /** Buy one, or everything that still fits when that is more than one. */
      const stock = (good: Good, key: string, price: number, room: number, locked: Words, buy: (s: SaveData, count: number) => ShopResult): Offer[] => {
        const words: Words = { ...locked, full: "You carry as many as you can" };
        const one = make(good, key === "potion" ? key : `buy-${key}`, price, (s) => buy(s, 1), words, "Buy 1");
        const fill = room > 1 && buy({ ...save, coins: Number.MAX_SAFE_INTEGER }, room).ok;
        return fill ? [one, make(good, `fill-${key}`, price * room, (s) => buy(s, room), words, `Buy ${room} more`)] : [one];
      };
      const potion: Good = {
        good: "potion",
        icon: ICON.potion,
        name: "Potion",
        detail: `Heals ${POTION.heal} HP. You carry ${save.potions} of ${POTION.maxCarry}.`,
      };
      const items = (Object.keys(ITEMS) as ItemId[]).flatMap((id) => {
        const def = ITEMS[id];
        const have = save.items[id] ?? 0;
        const good: Good = { good: id, icon: ICON.item[id], name: NAMES.item[id], detail: `${ITEM_EFFECTS[id]} You carry ${have} of ${def.maxCarry}.` };
        const offers = stock(good, id, def.price, def.maxCarry - have, needLevel(def.unlockLevel), (s, count) => buyItem(s, id, count));
        return have > 0 ? [...offers, make(good, `slot-${id}`, 0, (s) => equipItem(s, id), { own: "In slot" })] : offers;
      });
      return [...stock(potion, "potion", POTION.price, POTION.maxCarry - save.potions, {}, buyPotion), ...items];
    }
    case "swords":
      return (Object.keys(SWORDS) as SwordId[]).flatMap((id) => {
        const def = SWORDS[id];
        const tier = save.swords[id];
        const hit = def.onHit ? ` ${HIT_EFFECTS[def.onHit.status]} enemies for ${seconds(def.onHit.ms)}.` : "";
        const next = tier !== undefined && tier !== MAX_TIER ? `, next level ${def.damage[tier + 1 as Tier]}` : "";
        const level = tier !== undefined ? ` Level ${tier} of ${MAX_TIER}.` : "";
        const trait = [
          def.knockbackMul !== undefined && " Pushes enemies farther.",
          def.doubleEvery !== undefined && ` Every ${ordinal(def.doubleEvery)} hit strikes twice.`,
          def.bossMul !== undefined && ` Deals ${percent(def.bossMul)}% more damage to bosses.`,
        ].filter(Boolean).join("");
        const good: Good = { good: id, icon: ICON.sword[id], name: NAMES.sword[id], detail: `Damage ${def.damage[tier ?? 0]}${next}.${level}${trait}${hit}` };
        if (tier === undefined) return [make(good, `buy-${id}`, def.price, (s) => buySword(s, id), needLevel(def.unlockLevel))];
        return [
          make(good, `equip-${id}`, 0, (s) => equipSword(s, id), { own: "Equipped" }),
          make(good, `upgrade-${id}`, tier !== MAX_TIER ? def.upgrade[tier] : 0, (s) => upgradeSword(s, id)),
        ];
      });
    case "armor": {
      const tiers = ([1, 2, 3] as const).map((tier) => {
        const good: Good = {
          good: `armor-${tier}`,
          icon: ICON.armorTier[tier - 1]!,
          name: `Armor ${tier}`,
          detail: `You take ${percent(ARMOR.damageTakenMul[tier]!)}% less damage.`,
        };
        // Owned but taken off for a resistance armor: the button puts it back on.
        if (tier === save.armor && save.wornArmor !== null) return make(good, "wear-tier", 0, (s) => wearArmor(s, null));
        return make(good, `armor-${tier}`, ARMOR.price[tier - 1]!, (s) => buyArmor(s, tier), { own: tier === save.armor ? "Worn" : "Owned" });
      });
      const pieces = (Object.keys(ARMORS) as ArmorId[]).map((id) => {
        const def = ARMORS[id];
        const good: Good = {
          good: id,
          icon: ICON.armor[id],
          name: NAMES.armor[id],
          detail: `You take ${percent(def.damageTakenMul)}% less damage and ${[def.resist, def.alsoResist].flatMap((r) => (r ? [RESIST_NAMES[r]] : [])).join(" and ")} ${def.alsoResist ? "are" : "is"} ${percent(def.resistMul)}% weaker. Replaces Armor 1 to 3 while worn.`,
        };
        return save.armors.includes(id)
          ? make(good, `wear-${id}`, 0, (s) => wearArmor(s, id), { own: "Worn" })
          : make(good, `buy-${id}`, def.price, (s) => buyArmorPiece(s, id), needLevel(def.unlockLevel));
      });
      return [...tiers, ...pieces];
    }
    case "accessories":
      return (Object.keys(ACCESSORIES) as AccessoryId[]).map((id) => {
        const def = ACCESSORIES[id];
        const good: Good = { good: id, icon: ICON.accessory[id], name: NAMES.accessory[id], detail: accessoryDetail(def) };
        return save.accessories.includes(id)
          ? make(good, `equip-${id}`, 0, (s) => equipAccessory(s, id), { own: "Equipped" })
          : make(good, `buy-${id}`, def.price, (s) => buyAccessory(s, id), needLevel(def.unlockLevel));
      });
    case "heroes":
      return (Object.keys(HEROES) as HeroId[]).flatMap((id) => {
        const def = HEROES[id];
        const skill = def.skill;
        const good: Good = {
          good: id,
          icon: ICON.hero[id],
          name: NAMES.hero[id],
          detail: `${def.maxHp} HP, speed ${def.speed}. ${NAMES.skill[skill]} ${SKILL_USES[skill]}.`,
        };
        if (!save.heroes.includes(id)) return [make(good, `buy-${id}`, PRICES.heroes[id], (s) => buyHero(s, id))];
        const tier = save.skills[id];
        const next = tier !== MAX_TIER ? ` Next: ${skillAt(skill, (tier + 1) as Tier)}.` : "";
        const upgrade: Good = {
          good: `skill-${id}`,
          icon: ICON.skill[skill],
          name: `${NAMES.skill[skill]} (${NAMES.hero[id]})`,
          detail: `Now: ${skillAt(skill, tier)}.${next}`,
        };
        return [
          make(good, `pick-${id}`, 0, (s) => selectHero(s, id), { own: "Selected" }),
          make(upgrade, `skill-${id}`, tier !== MAX_TIER ? PRICES.skillUpgrade[tier] : 0, (s) => upgradeSkill(s, id)),
        ];
      });
  }
}
