import { describe, expect, it } from "vitest";
import { ARMOR, POTION, PRICES, SKILLS, SWORDS } from "../src/config/shop";
import {
  buyArmor,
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
          expect(offer.icon).toBeLessThan(13);
        }
      }
    }
  });

  it("offers equip and upgrade for an owned sword and the skill of an owned hero", () => {
    const save = ok(buyHero(rich(5000, late), "warden"));
    expect(shopOffers(save, "swords").map((o) => o.id)).toEqual(["equip-iron", "upgrade-iron", "buy-thorn", "buy-kingsbane"]);
    expect(shopOffers(save, "heroes").map((o) => o.id)).toEqual(["pick-knight", "skill-knight", "pick-warden", "skill-warden"]);
    expect(shopOffers(rich(0), "armor")).toHaveLength(3);
    expect(SKILLS.frostNova.slowMul).toBe(0.5);
  });
});
