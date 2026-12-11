import { BALANCE } from "../config/balance";
import type { ControlsMode, SaveData } from "../types/shared";

const SAVE_KEY = "spritestack-rpg-save";
const CONTROLS: readonly ControlsMode[] = ["auto", "always", "never"];

export const DEFAULT_SAVE: SaveData = {
  version: 1,
  coins: 0,
  potions: BALANCE.potion.start,
  settings: { controls: "auto", muted: false, shake: true, flash: true },
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function count(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** Never throws: anything unreadable or invalid falls back to the default, field by field. */
export function loadSave(s: Pick<Storage, "getItem">): SaveData {
  let data: Record<string, unknown> = {};
  try {
    data = asRecord(JSON.parse(s.getItem(SAVE_KEY) ?? "null"));
  } catch {
    // Blocked storage or corrupt JSON: keep the empty record.
  }
  if (data.version !== 1) return structuredClone(DEFAULT_SAVE);

  const settings = asRecord(data.settings);
  const defaults = DEFAULT_SAVE.settings;
  return {
    version: 1,
    coins: count(data.coins, DEFAULT_SAVE.coins),
    potions: Math.min(count(data.potions, DEFAULT_SAVE.potions), BALANCE.potion.maxCarry),
    settings: {
      controls: CONTROLS.find((mode) => mode === settings.controls) ?? defaults.controls,
      muted: flag(settings.muted, defaults.muted),
      shake: flag(settings.shake, defaults.shake),
      flash: flag(settings.flash, defaults.flash),
    },
  };
}

export function writeSave(s: Pick<Storage, "setItem">, d: SaveData): void {
  try {
    s.setItem(SAVE_KEY, JSON.stringify(d));
  } catch {
    // Storage full or blocked: the game keeps running without persistence.
  }
}

/** The next value when a menu button for this setting is pressed. */
export function nextSetting(s: SaveData["settings"], key: keyof SaveData["settings"]): SaveData["settings"] {
  if (key !== "controls") return { ...s, [key]: !s[key] };
  return { ...s, controls: CONTROLS[(CONTROLS.indexOf(s.controls) + 1) % CONTROLS.length]! };
}

/** Never throws: reading `window.localStorage` itself is refused when storage is blocked. */
export function browserStorage(): Pick<Storage, "getItem" | "setItem"> {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}
