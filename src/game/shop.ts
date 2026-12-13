import { ACCESSORIES, ARMOR, ARMORS, HEROES, ITEMS, POTION, PRICES, SKILLS, SWORDS } from "../config/shop";
import { ICON } from "../art/characters";
import type { AccessoryId, ArmorId, HeroId, ItemId, SaveData, SkillId, SwordId, Tier } from "../types/shared";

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

export function buyPotion(save: SaveData): ShopResult {
  if (save.potions >= POTION.maxCarry) return refuse("full");
  return pay(save, POTION.price, (s) => void (s.potions += 1));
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

export type ShopTab = "items" | "swords" | "armor" | "heroes";
export const SHOP_TABS: readonly ShopTab[] = ["items", "swords", "armor", "heroes"];

/** One button of the shop: what it is, what it costs and, when it cannot be used now, why. */
export interface Offer {
  id: string;
  /** Frame of the icons image. */
  icon: number;
  name: string;
  detail: string;
  /** What the button does: Buy, Equip, Upgrade or Play as. */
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
  hero: { knight: "Knight", warden: "Frost Warden", flameDancer: "Flame Dancer", paladin: "Paladin" },
  skill: { spinSlash: "Spin Slash", frostNova: "Frost Nova", fireRing: "Fire Ring", holyShield: "Holy Shield" },
  armor: { coldArmor: "Fur Mantle", poisonArmor: "Herbal Mail", fireArmor: "Ashen Plate" },
  item: { antidote: "Antidote", hotDrink: "Hot Drink", bomb: "Bomb", tonic: "Strength Tonic" },
  accessory: { swiftBoots: "Swift Boots", coinRing: "Coin Ring", iceCleats: "Ice Cleats", warmCharm: "Warm Charm", lifeAmulet: "Life Amulet" },
};

const VERBS: Record<string, string> = { equip: "Equip", upgrade: "Upgrade", skill: "Upgrade", pick: "Play as" };

const percent = (mul: number): number => Math.round((1 - mul) * 100);

/** Why a refused action was refused, in words; `owned` and `locked` read differently per action. */
function words(reason: ShopReason, own: string, locked: string): string {
  const text: Record<ShopReason, string> = {
    coins: "Not enough coins",
    full: "Potions are full",
    owned: own,
    max: "Already at the top level",
    locked,
    order: "Buy the earlier armor first",
  };
  return text[reason];
}

/** The offers of one tab for this save. Built from the rules above, so a button and its refusal never disagree. */
export function shopOffers(save: SaveData, tab: ShopTab): Offer[] {
  const make = (
    id: string,
    icon: number,
    name: string,
    detail: string,
    price: number,
    run: (s: SaveData) => ShopResult,
    own: string,
    locked: string,
  ): Offer => {
    const result = run(save);
    return { id, icon, name, detail, verb: VERBS[id.split("-")[0]!] ?? "Buy", price, run, blocked: result.ok ? null : words(result.reason, own, locked) };
  };
  switch (tab) {
    case "items":
      return [
        make("potion", ICON.potion, "Potion", `Heals ${POTION.heal} HP. You carry ${save.potions} of ${POTION.maxCarry}.`, POTION.price, buyPotion, "", ""),
      ];
    case "swords":
      return (Object.keys(SWORDS) as SwordId[]).flatMap((id) => {
        const def = SWORDS[id];
        const tier = save.swords[id];
        const name = NAMES.sword[id];
        if (tier === undefined) {
          const need = `Clear level ${def.unlockLevel} to unlock`;
          return [make(`buy-${id}`, ICON.sword[id], name, `Damage ${def.damage[0]}`, def.price, (s) => buySword(s, id), "", need)];
        }
        const equipped = save.sword === id;
        return [
          make(`equip-${id}`, ICON.sword[id], name, `Damage ${def.damage[tier]} (level ${tier} of ${MAX_TIER})`, 0, (s) => equipSword(s, id), "Equipped", ""),
          make(
            `upgrade-${id}`,
            ICON.sword[id],
            `Upgrade ${name}`,
            tier !== MAX_TIER ? `Damage ${def.damage[tier]} to ${def.damage[tier + 1 as Tier]}${equipped ? "" : " (not equipped)"}` : `Damage ${def.damage[tier]}`,
            tier !== MAX_TIER ? def.upgrade[tier] : 0,
            (s) => upgradeSword(s, id),
            "",
            "",
          ),
        ];
      });
    case "armor":
      return ([1, 2, 3] as const).map((tier) =>
        make(
          `armor-${tier}`,
          ICON.armorTier[tier - 1]!,
          `Armor ${tier}`,
          `You take ${percent(ARMOR.damageTakenMul[tier]!)}% less damage`,
          ARMOR.price[tier - 1]!,
          (s) => buyArmor(s, tier),
          "Worn",
          "",
        ),
      );
    case "heroes":
      return (Object.keys(HEROES) as HeroId[]).flatMap((id) => {
        const skill = HEROES[id].skill;
        const hero = save.heroes.includes(id)
          ? make(`pick-${id}`, ICON.hero[id], NAMES.hero[id], `${HEROES[id].maxHp} HP, skill ${NAMES.skill[skill]}`, 0, (s) => selectHero(s, id), "Playing as this hero", "")
          : make(`buy-${id}`, ICON.hero[id], NAMES.hero[id], `${HEROES[id].maxHp} HP, skill ${NAMES.skill[skill]}`, PRICES.heroes[id], (s) => buyHero(s, id), "", "");
        if (!save.heroes.includes(id)) return [hero];
        const tier = save.skills[id];
        const upgrade = make(
          `skill-${id}`,
          ICON.skill[skill],
          `${NAMES.skill[skill]} (${NAMES.hero[id]})`,
          tier !== MAX_TIER ? `Damage ${SKILLS[skill].damage[tier]} to ${SKILLS[skill].damage[tier + 1 as Tier]}` : `Damage ${SKILLS[skill].damage[tier]}`,
          tier !== MAX_TIER ? PRICES.skillUpgrade[tier] : 0,
          (s) => upgradeSkill(s, id),
          "",
          "",
        );
        return [hero, upgrade];
      });
  }
}
