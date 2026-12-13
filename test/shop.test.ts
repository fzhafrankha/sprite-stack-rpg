import { describe, expect, it } from "vitest";
import { ACCESSORIES, ARMOR, ARMORS, ITEMS, POTION, PRICES, SKILLS, SWORDS } from "../src/config/shop";
import {
  buyAccessory,
  buyArmor,
  buyArmorPiece,
  buyItem,
  equipAccessory,
  equipItem,
  wearArmor,
  buyHero,
  buyPotion,
  buySword,
  equipSword,
  type ShopResult,
  selectHero,
  shopOffers,
  SHOP_TABS,
  upgradeSkill,
  upgradeSword,
} from "../src/game/shop";
import { DEFAULT_SAVE } from "../src/save/save";
import { IMAGES } from "../src/stack/models";
import type { SaveData, Tier } from "../src/types/shared";

/** A save with coins, deep-frozen so any write to the input throws. */
function rich(coins: number, patch: Partial<SaveData> = {}): SaveData {
  const save: SaveData = { ...structuredClone(DEFAULT_SAVE), ...patch, coins };
  const freeze = (o: object): void => {
    for (const v of Object.values(o)) if (typeof v === "object" && v !== null) freeze(v);
    Object.freeze(o);
  };
  freeze(save);
  return save;
}

const ok = (r: ShopResult): SaveData => {
  if (!r.ok) throw new Error(`refused: ${r.reason}`);
  return r.save;
};
const reason = (r: ShopResult): string => (r.ok ? "ok" : r.reason);
const late = { progress: { ...DEFAULT_SAVE.progress, unlocked: 9 } };

describe("potions", () => {
  it("costs coins, adds one, leaves the input alone", () => {
    const before = rich(100, { potions: 1 });
    const after = ok(buyPotion(before));
    expect([after.coins, after.potions]).toEqual([100 - POTION.price, 2]);
    expect([before.coins, before.potions]).toEqual([100, 1]);
  });

  it("refuses at the carry limit and when poor, full first", () => {
    expect(reason(buyPotion(rich(100, { potions: POTION.maxCarry })))).toBe("full");
    expect(reason(buyPotion(rich(0, { potions: POTION.maxCarry })))).toBe("full");
    expect(reason(buyPotion(rich(POTION.price - 1, { potions: 0 })))).toBe("coins");
    for (const count of [0, -1, 1.5]) expect(reason(buyPotion(rich(100, { potions: 1 }), count))).toBe("full");
  });
});

describe("swords", () => {
  it("upgrades iron from tier 0 to 3 at the listed prices, then refuses", () => {
    let save = rich(10_000);
    for (const tier of [0, 1, 2] as const) {
      const next = ok(upgradeSword(save, "iron"));
      expect(next.swords.iron).toBe(tier + 1);
      expect(save.coins - next.coins).toBe(SWORDS.iron.upgrade[tier]);
      save = next;
    }
    expect(reason(upgradeSword(save, "iron"))).toBe("max");
  });

  it("cannot upgrade or equip a sword that is not owned", () => {
    expect(reason(upgradeSword(rich(1000), "thorn"))).toBe("locked");
    expect(reason(equipSword(rich(1000), "thorn"))).toBe("locked");
  });

  it("buys thorn once, then equips it", () => {
    const bought = ok(buySword(rich(200), "thorn"));
    expect([bought.coins, bought.swords.thorn]).toEqual([50, 0]);
    expect(reason(buySword(bought, "thorn"))).toBe("owned");
    expect(ok(equipSword(bought, "thorn")).sword).toBe("thorn");
    expect(reason(equipSword(bought, "iron"))).toBe("owned");
  });

  it("holds kingsbane back until level 8 is cleared", () => {
    expect(reason(buySword(rich(1000), "kingsbane"))).toBe("locked");
    expect(reason(buySword(rich(1000, { progress: { ...DEFAULT_SAVE.progress, unlocked: 8 } }), "kingsbane"))).toBe("locked");
    expect(ok(buySword(rich(1000, late), "kingsbane")).swords.kingsbane).toBe(0);
    expect(reason(buySword(rich(10, late), "kingsbane"))).toBe("coins");
  });
});

describe("armor", () => {
  it("is bought in order", () => {
    expect(reason(buyArmor(rich(1000), 2))).toBe("order");
    const one = ok(buyArmor(rich(1000), 1));
    expect([one.armor, one.coins]).toEqual([1, 1000 - ARMOR.price[0]]);
    expect(reason(buyArmor(one, 1))).toBe("owned");
    expect(reason(buyArmor(one, 0))).toBe("owned");
    expect(ok(buyArmor(one, 2)).armor).toBe(2);
    expect(reason(buyArmor(rich(10), 1))).toBe("coins");
  });
});

describe("heroes", () => {
  it("buys the warden, then selects and upgrades them", () => {
    expect(reason(selectHero(rich(1000), "warden"))).toBe("locked");
    expect(reason(upgradeSkill(rich(1000), "warden"))).toBe("locked");
    const price = PRICES.heroes.warden;
    const bought = ok(buyHero(rich(price + 100), "warden"));
    expect(bought.heroes).toContain("warden");
    expect(bought.coins).toBe(100);
    expect(reason(buyHero(bought, "warden"))).toBe("owned");
    expect(ok(selectHero(bought, "warden")).hero).toBe("warden");
    expect(reason(buyHero(rich(price - 1), "warden"))).toBe("coins");
  });

  it("upgrades a skill three times at the listed prices", () => {
    let save = rich(10_000);
    for (const tier of [0, 1, 2] as const) {
      const next = ok(upgradeSkill(save, "knight"));
      expect(next.skills.knight).toBe(tier + 1);
      expect(save.coins - next.coins).toBe(PRICES.skillUpgrade[tier]);
      save = next;
    }
    expect(reason(upgradeSkill(save, "knight"))).toBe("max");
    expect(save.skills.warden).toBe(0);
  });
});

describe("invariants", () => {
  it("never lets coins go negative over 200 random actions, and never mutates its input", () => {
    let seed = 7;
    const rand = (n: number): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) % n);
    let save = rich(500, late);
    const actions: ((s: SaveData) => ShopResult)[] = [
      buyPotion,
      (s) => buySword(s, "thorn"),
      (s) => buySword(s, "kingsbane"),
      (s) => upgradeSword(s, "iron"),
      (s) => upgradeSword(s, "thorn"),
      (s) => equipSword(s, "thorn"),
      (s) => buyArmor(s, rand(4) as Tier),
      (s) => buyHero(s, "warden"),
      (s) => selectHero(s, "warden"),
      (s) => upgradeSkill(s, "warden"),
    ];
    for (let i = 0; i < 200; i++) {
      const result = actions[rand(actions.length)]!(save);
      if (result.ok) {
        expect(result.save.coins).toBeGreaterThanOrEqual(0);
        expect(result.save.coins).toBeLessThanOrEqual(save.coins);
        save = rich(Math.min(result.save.coins + rand(60), 600), result.save); // frozen again; income keeps it moving
      }
    }
  });
});

describe("shop offers", () => {
  it("lists a refusal in words for each blocked offer, and none for a working one", () => {
    const poor = shopOffers(rich(0), "items")[0]!;
    expect(poor.blocked).toBe("Not enough coins");
    expect(shopOffers(rich(100), "items")[0]!.blocked).toBeNull();
    const kings = shopOffers(rich(1000), "swords").find((o) => o.id === "buy-kingsbane")!;
    expect(kings.blocked).toBe("Clear level 8 to unlock");
  });

  it("agrees with the rules on every tab", () => {
    for (const save of [rich(0), rich(5000, late)]) {
      for (const tab of SHOP_TABS) {
        for (const offer of shopOffers(save, tab)) {
          expect(offer.blocked === null).toBe(offer.run(save).ok);
          expect(offer.icon).toBeGreaterThanOrEqual(0);
          expect(offer.icon).toBeLessThan(IMAGES.icons.w / IMAGES.icons.frameW);
        }
      }
    }
  });

  it("offers equip and upgrade for an owned sword and the skill of an owned hero", () => {
    const save = ok(buyHero(rich(5000, late), "warden"));
    expect(shopOffers(save, "swords").map((o) => o.id)).toEqual(["equip-iron", "upgrade-iron", "buy-thorn", "buy-kingsbane", "buy-venom", "buy-ember", "buy-frost"]);
    expect(shopOffers(save, "heroes").map((o) => o.id)).toEqual(["pick-knight", "skill-knight", "pick-warden", "skill-warden", "buy-flameDancer", "buy-paladin", "buy-stormCaller"]);
    expect(shopOffers(rich(0), "armor")).toHaveLength(3 + Object.keys(ARMORS).length);
    expect(SKILLS.frostNova.slowMul).toBe(0.5);
  });
});

/** A save with every level open. */
const open = (coins: number, patch: Partial<SaveData> = {}): SaveData => rich(coins, { progress: { ...DEFAULT_SAVE.progress, unlocked: 99 }, ...patch });

describe("resistance armors", () => {
  it("buys once after its unlock level, and wearing is a separate choice", () => {
    expect(reason(buyArmorPiece(rich(10_000), "coldArmor"))).toBe("locked");
    const bought = ok(buyArmorPiece(open(1000), "coldArmor"));
    expect([bought.coins, bought.armors, bought.wornArmor]).toEqual([1000 - ARMORS.coldArmor.price, ["coldArmor"], null]);
    expect(reason(buyArmorPiece(bought, "coldArmor"))).toBe("owned");
    expect(reason(buyArmorPiece(open(ARMORS.fireArmor.price - 1), "fireArmor"))).toBe("coins");
  });

  it("wears an owned armor and takes it off for the tiered one, keeping the tier", () => {
    const owner = open(0, { armor: 2, armors: ["poisonArmor"] });
    expect(reason(wearArmor(owner, "coldArmor"))).toBe("locked");
    const worn = ok(wearArmor(owner, "poisonArmor"));
    expect([worn.wornArmor, worn.armor]).toEqual(["poisonArmor", 2]);
    expect(reason(wearArmor(worn, "poisonArmor"))).toBe("owned");
    expect(ok(wearArmor(worn, null)).wornArmor).toBeNull();
    expect(reason(wearArmor(owner, null))).toBe("owned");
  });

  it("wears the tiered armor again when a new tier is bought", () => {
    const after = ok(buyArmor(open(1000, { armors: ["poisonArmor"], wornArmor: "poisonArmor" }), 1));
    expect([after.armor, after.wornArmor]).toEqual([1, null]);
  });
});

describe("items", () => {
  it("buys in numbers up to the carry cap and fills an empty slot", () => {
    const first = ok(buyItem(open(1000), "bomb", 2));
    expect([first.coins, first.items, first.item]).toEqual([1000 - 2 * ITEMS.bomb.price, { bomb: 2 }, "bomb"]);
    const second = ok(buyItem(first, "antidote"));
    expect([second.items, second.item]).toEqual([{ bomb: 2, antidote: 1 }, "bomb"]);
    expect(reason(buyItem(first, "bomb", ITEMS.bomb.maxCarry - 1))).toBe("full");
    expect(reason(buyItem(open(1000), "bomb", 0))).toBe("full");
    expect(reason(buyItem(open(ITEMS.tonic.price * 2 - 1), "tonic", 2))).toBe("coins");
    expect(reason(buyItem(rich(1000), "hotDrink"))).toBe("locked");
  });

  it("fills a slot whose item is used up", () => {
    expect(ok(buyItem(open(1000, { items: { bomb: 0 }, item: "bomb" }), "antidote")).item).toBe("antidote");
  });

  it("equips only a carried item", () => {
    const save = open(0, { items: { bomb: 1, tonic: 0 }, item: "bomb" });
    expect(reason(equipItem(save, "tonic"))).toBe("locked");
    expect(reason(equipItem(save, "bomb"))).toBe("owned");
    expect(ok(equipItem(open(0, { items: { antidote: 2 }, item: "bomb" }), "antidote")).item).toBe("antidote");
  });
});

describe("accessories", () => {
  it("buys once after its unlock level, then equips into the one slot", () => {
    expect(reason(buyAccessory(rich(10_000), "iceCleats"))).toBe("locked");
    const boots = ok(buyAccessory(open(1000), "swiftBoots"));
    expect([boots.coins, boots.accessories, boots.accessory]).toEqual([1000 - ACCESSORIES.swiftBoots.price, ["swiftBoots"], null]);
    expect(reason(buyAccessory(boots, "swiftBoots"))).toBe("owned");
    expect(reason(equipAccessory(boots, "coinRing"))).toBe("locked");
    const worn = ok(equipAccessory(ok(buyAccessory(ok(equipAccessory(boots, "swiftBoots")), "coinRing")), "coinRing"));
    expect([worn.accessory, worn.accessories]).toEqual(["coinRing", ["swiftBoots", "coinRing"]]);
  });
});

describe("new swords and heroes", () => {
  it("sells the new swords and heroes through the existing rules", () => {
    expect(reason(buySword(rich(10_000), "frost"))).toBe("locked");
    expect(ok(buySword(open(1000), "venom")).swords.venom).toBe(0);
    const paladin = ok(buyHero(rich(PRICES.heroes.paladin), "paladin"));
    expect([paladin.heroes, paladin.coins]).toEqual([["knight", "paladin"], 0]);
    expect(ok(upgradeSkill(open(1000, { heroes: ["knight", "flameDancer"] }), "flameDancer")).skills.flameDancer).toBe(1);
  });
});

describe("shop offers for items, armor, accessories and skills", () => {
  const ids = (save: SaveData, tab: (typeof SHOP_TABS)[number]): string[] => shopOffers(save, tab).map((o) => o.id);
  const offer = (save: SaveData, tab: (typeof SHOP_TABS)[number], id: string): ReturnType<typeof shopOffers>[number] => {
    const found = shopOffers(save, tab).find((o) => o.id === id);
    if (!found) throw new Error(`no offer ${id}`);
    return found;
  };

  it("has a tab for each kind of goods", () => {
    expect(SHOP_TABS).toEqual(["items", "swords", "armor", "accessories", "heroes"]);
  });

  it("buys one potion or item, or as many as fill the bag", () => {
    const save = open(1000, { potions: 0 });
    expect(ok(offer(save, "items", "fill-potion").run(save)).potions).toBe(POTION.maxCarry);
    const fill = offer(save, "items", "fill-antidote");
    expect([fill.verb, fill.price]).toEqual([`Buy ${ITEMS.antidote.maxCarry} more`, ITEMS.antidote.price * ITEMS.antidote.maxCarry]);
    expect(ok(fill.run(save)).items.antidote).toBe(ITEMS.antidote.maxCarry);
    const almost = open(1000, { items: { antidote: ITEMS.antidote.maxCarry - 1 }, item: "antidote" });
    expect(ids(almost, "items")).not.toContain("fill-antidote");
    expect(offer(almost, "items", "slot-antidote").blocked).toBe("In slot");
    const full = open(1000, { items: { antidote: ITEMS.antidote.maxCarry } });
    expect(offer(full, "items", "buy-antidote").blocked).toBe("You carry as many as you can");
  });

  it("locks an item until its level and offers no fill or slot for it", () => {
    const save = rich(1000);
    expect(offer(save, "items", "buy-bomb").blocked).toBe(`Clear level ${ITEMS.bomb.unlockLevel} to unlock`);
    expect(ids(save, "items")).not.toContain("fill-bomb");
    expect(ids(save, "items")).not.toContain("slot-bomb");
    expect(offer(save, "items", "buy-antidote").blocked).toBeNull();
  });

  it("marks the tiered armor worn, and offers to wear it again under a resistance armor", () => {
    const worn = open(0, { armor: 2 });
    expect(offer(worn, "armor", "armor-1").verb).toBe("Owned");
    expect(offer(worn, "armor", "armor-2").verb).toBe("Worn");
    const under = open(0, { armor: 2, armors: ["fireArmor"], wornArmor: "fireArmor" });
    expect(ids(under, "armor")).not.toContain("armor-2");
    expect(offer(under, "armor", "wear-tier").blocked).toBeNull();
    expect(offer(under, "armor", "wear-fireArmor").verb).toBe("Worn");
    expect(ids(under, "armor")).toContain("buy-coldArmor");
  });

  it("buys an accessory, then equips it", () => {
    const save = open(1000);
    const bought = ok(offer(save, "accessories", "buy-swiftBoots").run(save));
    const after = ok(offer(bought, "accessories", "equip-swiftBoots").run(bought));
    expect(offer(after, "accessories", "equip-swiftBoots").verb).toBe("Equipped");
  });

  it("says what each good does, from the config numbers", () => {
    const save = open(0, { heroes: ["knight", "paladin"] });
    expect(offer(save, "swords", "buy-venom").detail).toBe("Damage 24. Poisons enemies for 3 s.");
    expect(offer(save, "swords", "equip-iron").detail).toBe("Damage 20, next level 23. Level 0 of 3. Pushes enemies farther.");
    expect(offer(save, "swords", "buy-thorn").detail).toBe("Damage 22. Every 3rd hit strikes twice.");
    expect(offer(save, "swords", "buy-kingsbane").detail).toBe("Damage 30. Deals 20% more damage to bosses.");
    expect(offer(save, "armor", "buy-fireArmor").detail).toBe("You take 18% less damage and burn and heat are 75% weaker. Replaces Armor 1 to 3 while worn.");
    expect(offer(save, "accessories", "buy-iceCleats").detail).toBe("You do not slide on ice.");
    expect(offer(save, "accessories", "buy-lifeAmulet").detail).toBe("+20 maximum HP.");
    expect(offer(save, "items", "buy-tonic").detail).toBe("You deal 50% more damage for 10 s. You carry 0 of 3.");
    expect(offer(save, "heroes", "skill-paladin").detail).toBe("Now: heals 15 HP, blocks hits 1 s, ready every 9 s. Next: heals 20 HP, blocks hits 1.2 s, ready every 8.5 s.");
  });

  it("has a one-line description for every offer, with no missing value", () => {
    for (const save of [rich(0), open(0, { heroes: ["knight", "warden", "flameDancer", "paladin"] })]) {
      for (const tab of SHOP_TABS) for (const o of shopOffers(save, tab)) expect(o.detail, o.id).toMatch(/^(?!.*(undefined|NaN))[^\n]+\.$/);
    }
  });
});

describe("storm caller and the frozen nova", () => {
  const offer = (save: SaveData, id: string): string => shopOffers(save, "heroes").find((o) => o.id === id)!.detail;

  it("is sold in line with the other heroes, with plain text for both skills", () => {
    const { warden, paladin, stormCaller } = PRICES.heroes;
    expect(stormCaller).toBeGreaterThanOrEqual(warden);
    expect(stormCaller).toBeLessThanOrEqual(paladin);
    const save = open(0, { heroes: ["knight", "warden", "stormCaller"] });
    expect(offer(save, "skill-stormCaller")).toContain("jumps to 3 more, stuns 0.4 s");
    expect(offer(save, "skill-warden")).toContain("freezes 0.8 s");
    expect(ok(buyHero(rich(stormCaller), "stormCaller")).heroes).toContain("stormCaller");
  });
});
