import { ACCESSORIES, ARMORS, HEROES, ITEMS, POTION, SWORDS } from "../config/shop";
import { TEST_MODE } from "../config/testMode";
import { LEVELS } from "../data/levels";
import type { AccessoryId, ArmorId, HeroId, ItemId, SaveData, SwordId } from "../types/shared";

/** True when the address asks for test mode. It works in the built game too. */
export const isTestMode = (search: string): boolean => new URLSearchParams(search).has("test");

/** The same storage under other keys, so test mode never reads or writes real progress. */
export function testStorage(s: Pick<Storage, "getItem" | "setItem">): Pick<Storage, "getItem" | "setItem"> {
  return { getItem: (key) => s.getItem(`${key}.test`), setItem: (key, value) => s.setItem(`${key}.test`, value) };
}

/** A copy of the save with every level open and every good owned and fully upgraded. */
export function ownEverything(save: SaveData): SaveData {
  const items = Object.keys(ITEMS) as ItemId[];
  return {
    ...save,
    potions: POTION.maxCarry,
    heroes: Object.keys(HEROES) as HeroId[],
    swords: Object.fromEntries((Object.keys(SWORDS) as SwordId[]).map((id) => [id, 3])),
    armor: 3,
    armors: Object.keys(ARMORS) as ArmorId[],
    items: Object.fromEntries(items.map((id) => [id, ITEMS[id].maxCarry])),
    item: save.item ?? items[0]!,
    accessories: Object.keys(ACCESSORIES) as AccessoryId[],
    skills: Object.fromEntries(Object.keys(HEROES).map((id) => [id, 3])) as SaveData["skills"],
    progress: { ...save.progress, unlocked: LEVELS.length },
  };
}

/** Frame times for the on-screen counter. */
export class FrameStats {
  private readonly frames: number[] = [];
  private total = 0;

  add(ms: number): void {
    this.frames.push(ms);
    this.total += ms;
    while (this.total - this.frames[0]! >= TEST_MODE.worstWindowMs) this.total -= this.frames.shift()!;
  }

  /** ms is the mean over the last refresh; worst is the slowest frame of the whole window. */
  read(): { fps: number; ms: number; worst: number } {
    let recent = 0;
    let count = 0;
    let worst = 0;
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const ms = this.frames[i]!;
      if (recent < TEST_MODE.fpsRefreshMs) {
        recent += ms;
        count++;
      }
      worst = Math.max(worst, ms);
    }
    const ms = count ? recent / count : 0;
    return { fps: ms ? Math.round(1000 / ms) : 0, ms, worst };
  }
}
