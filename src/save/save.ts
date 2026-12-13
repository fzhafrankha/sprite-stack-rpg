import { ACCESSORIES, ARMORS, HEROES, ITEMS, POTION, SWORDS } from "../config/shop";
import { LEVELS } from "../data/levels";
import type { LevelId } from "../types/level";
import type { AccessoryId, ArmorId, HeroId, ItemId, SaveData, SwordId, Tier } from "../types/shared";
import { DEFAULT_SETTINGS, readSettings } from "./settings";

const SAVE_KEY = "spritestack-rpg-save";
/** Where a save this version cannot read is copied before it gets overwritten. */
const BACKUP_KEY = `${SAVE_KEY}.bak`;
/** One source for how many levels there are. */
const LEVEL_COUNT = LEVELS.length;

export const DEFAULT_SAVE: SaveData = {
  version: 2,
  coins: 0,
  potions: POTION.start,
  hero: "knight",
  heroes: ["knight"],
  sword: "iron",
  swords: { iron: 0 },
  armor: 0,
  armors: [],
  wornArmor: null,
  items: {},
  item: null,
  accessories: [],
  accessory: null,
  skills: { knight: 0, warden: 0, flameDancer: 0, paladin: 0, stormCaller: 0 },
  settings: DEFAULT_SETTINGS,
  progress: { unlocked: 1, cleared: [], chests: {}, finished: false },
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function count(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

/** The fields v1 had; everything else starts fresh. */
export function migrate(v1: unknown): SaveData {
  const old = asRecord(v1);
  return {
    ...structuredClone(DEFAULT_SAVE),
    coins: count(old.coins, DEFAULT_SAVE.coins),
    potions: Math.min(count(old.potions, DEFAULT_SAVE.potions), POTION.maxCarry),
    settings: readSettings(old.settings),
  };
}

// From the config records, so a new id is read back without touching this file.
const HERO_IDS = Object.keys(HEROES) as HeroId[];
const SWORD_IDS = Object.keys(SWORDS) as SwordId[];
const ARMOR_IDS = Object.keys(ARMORS) as ArmorId[];
const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
const ACCESSORY_IDS = Object.keys(ACCESSORIES) as AccessoryId[];
const LEVEL_IDS: readonly LevelId[] = LEVELS.map((level) => level.id);

function tier(value: unknown): Tier {
  return value === 1 || value === 2 || value === 3 ? value : 0;
}

/** Each field is checked alone, so one bad value never costs the player the rest. */
function readV2(data: Record<string, unknown>): SaveData {
  const save = migrate(data);
  const owned = Array.isArray(data.heroes) ? data.heroes : [];
  // The knight is always owned: he is the fallback hero.
  save.heroes = HERO_IDS.filter((id) => id === "knight" || owned.includes(id));
  save.hero = save.heroes.find((id) => id === data.hero) ?? "knight";
  const swords = asRecord(data.swords);
  for (const id of SWORD_IDS) if (id in swords) save.swords[id] = tier(swords[id]);
  save.sword = SWORD_IDS.find((id) => id === data.sword && save.swords[id] !== undefined) ?? "iron";
  save.armor = tier(data.armor);
  const skills = asRecord(data.skills);
  for (const id of HERO_IDS) save.skills[id] = tier(skills[id]);
  // Fields added with the shop expansion: an older save has none of them and keeps the defaults.
  const armors: unknown[] = Array.isArray(data.armors) ? data.armors : [];
  save.armors = ARMOR_IDS.filter((id) => armors.includes(id));
  save.wornArmor = save.armors.find((id) => id === data.wornArmor) ?? null;
  const items = asRecord(data.items);
  for (const id of ITEM_IDS) {
    const n = Math.min(count(items[id], 0), ITEMS[id].maxCarry);
    if (n > 0) save.items[id] = n;
  }
  save.item = ITEM_IDS.find((id) => id === data.item) ?? null;
  const accessories: unknown[] = Array.isArray(data.accessories) ? data.accessories : [];
  save.accessories = ACCESSORY_IDS.filter((id) => accessories.includes(id));
  save.accessory = save.accessories.find((id) => id === data.accessory) ?? null;

  const progress = asRecord(data.progress);
  save.progress.unlocked = Math.min(LEVEL_COUNT, Math.max(1, count(progress.unlocked, 1)));
  const cleared: unknown[] = Array.isArray(progress.cleared) ? progress.cleared : [];
  save.progress.cleared = LEVEL_IDS.filter((id) => cleared.includes(id));
  const chests = asRecord(progress.chests);
  for (const id of LEVEL_IDS) {
    const opened = chests[id];
    if (!Array.isArray(opened)) continue;
    const valid = [...new Set(opened.filter((n): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0))];
    if (valid.length > 0) save.progress.chests[id] = valid;
  }
  save.progress.finished = progress.finished === true;
  return save;
}

/** Never throws: anything unreadable or invalid falls back to the default, field by field. */
export function loadSave(s: Pick<Storage, "getItem" | "setItem">): SaveData {
  let raw: string | null = null;
  let data: Record<string, unknown> | null = null;
  try {
    raw = s.getItem(SAVE_KEY);
    const parsed: unknown = JSON.parse(raw ?? "null");
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
  } catch {
    // Blocked storage or corrupt JSON: treated as unreadable below.
  }
  if (data?.version === 1) return migrate(data);
  if (data?.version === 2) return readV2(data);
  // Kept aside, so a save from a newer version (or a damaged one) is not lost by the next write.
  if (raw !== null) writeRaw(s, BACKUP_KEY, raw);
  return structuredClone(DEFAULT_SAVE);
}

export function writeSave(s: Pick<Storage, "setItem">, d: SaveData): void {
  writeRaw(s, SAVE_KEY, JSON.stringify(d));
}

function writeRaw(s: Pick<Storage, "setItem">, key: string, value: string): void {
  try {
    s.setItem(key, value);
  } catch {
    // Storage full or blocked: the game keeps running without persistence.
  }
}

/** Never throws: reading `window.localStorage` itself is refused when storage is blocked. */
export function browserStorage(): Pick<Storage, "getItem" | "setItem"> {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}
