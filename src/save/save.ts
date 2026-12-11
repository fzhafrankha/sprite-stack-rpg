import { POTION } from "../config/shop";
import type { SaveData } from "../types/shared";
import { DEFAULT_SETTINGS, readSettings } from "./settings";

const SAVE_KEY = "spritestack-rpg-save";
/** Where a save this version cannot read is copied before it gets overwritten. */
const BACKUP_KEY = `${SAVE_KEY}.bak`;
const LEVEL_COUNT = 16;

export const DEFAULT_SAVE: SaveData = {
  version: 2,
  coins: 0,
  potions: POTION.start,
  hero: "knight",
  heroes: ["knight"],
  sword: "iron",
  swords: { iron: 0 },
  armor: 0,
  skills: { knight: 0, warden: 0 },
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

// shortcut: only coins, potions, settings and the unlock count are read back; the shop stream validates the rest.
function readV2(data: Record<string, unknown>): SaveData {
  const save = migrate(data);
  const progress = asRecord(data.progress);
  save.progress.unlocked = Math.min(LEVEL_COUNT, Math.max(1, count(progress.unlocked, 1)));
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
