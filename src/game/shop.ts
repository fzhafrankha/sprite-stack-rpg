import { ARMOR, HEROES, POTION, PRICES, SKILLS, SWORDS } from "../config/shop";
import type { HeroId, SaveData, SwordId, Tier } from "../types/shared";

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

/** A sword is sold once the level after `unlockLevel` is open. */
const swordOpen = (save: SaveData, id: SwordId): boolean => save.progress.unlocked > SWORDS[id].unlockLevel;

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
  return pay(save, ARMOR.price[tier - 1]!, (s) => void (s.armor = tier));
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

const NAMES = {
  sword: { iron: "Iron Sword", thorn: "Thorn Sword", kingsbane: "Kingsbane" },
  hero: { knight: "Knight", warden: "Frost Warden" },
  skill: { spinSlash: "Spin Slash", frostNova: "Frost Nova" },
} as const;

/** Frames of the icons image, in the order the art lists them. */
const ICON = { coin: 0, potion: 1, sword: { iron: 2, thorn: 3, kingsbane: 4 }, armor: [5, 6, 7], hero: { knight: 8, warden: 9 }, skill: { spinSlash: 10, frostNova: 11 } } as const;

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
          ICON.armor[tier - 1]!,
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
