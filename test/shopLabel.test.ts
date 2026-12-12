import { describe, expect, it } from "vitest";
import { SHOP_TABS, shopOffers } from "../src/game/shop";
import { DEFAULT_SAVE } from "../src/save/save";
import { actionPhrase } from "../src/ui/shop";

describe("shop button names", () => {
  it("never say the same word twice", () => {
    for (const tab of SHOP_TABS) {
      for (const offer of shopOffers(DEFAULT_SAVE, tab)) {
        expect(actionPhrase(offer), offer.id).not.toMatch(/\b(\w+) \1\b/);
        expect(actionPhrase(offer)).toContain(offer.verb);
      }
    }
  });
});
