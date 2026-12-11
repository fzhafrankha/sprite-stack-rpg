import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { DEFAULT_SAVE, loadSave, migrate, writeSave } from "../src/save/save";
import { DEFAULT_SETTINGS, nextSetting, readSettings } from "../src/save/settings";
import type { SaveData } from "../src/types/shared";

/** Storage holding one raw save; writes land in the returned map. */
function stored(v: string | null): Pick<Storage, "getItem" | "setItem"> & { written: Map<string, string> } {
  const written = new Map<string, string>();
  return { written, getItem: (k) => (k === "spritestack-rpg-save" ? v : null), setItem: (k, value) => void written.set(k, value) };
}

describe("save", () => {
  it.each([null, "", "{oops", "[]", '{"version":99}'])("falls back on %s", (raw) => {
    expect(loadSave(stored(raw))).toEqual(DEFAULT_SAVE);
  });

  it("copies a save it cannot read aside before anything overwrites it", () => {
    const s = stored('{"version":3,"coins":999}');
    loadSave(s);
    expect(s.written.get("spritestack-rpg-save.bak")).toBe('{"version":3,"coins":999}');
    const empty = stored(null);
    loadSave(empty);
    expect(empty.written.size).toBe(0);
  });

  it("migrates v1 coins, potions and settings", () => {
    const v1 = { version: 1, coins: 70, potions: 2, settings: { controls: "never", muted: true, shake: false, flash: true } };
    const d = loadSave(stored(JSON.stringify(v1)));
    expect([d.version, d.coins, d.potions, d.hero, d.progress.unlocked]).toEqual([2, 70, 2, "knight", 1]);
    expect(d.settings).toEqual({ ...DEFAULT_SETTINGS, controls: "never", muted: true, shake: false });
    expect(migrate({ coins: -5 }).coins).toBe(0);
  });

  it("starts a new save with the configured potions and caps them at the carry limit", () => {
    expect(DEFAULT_SAVE.potions).toBe(BALANCE.potion.start);
    expect(loadSave(stored('{"version":2,"potions":99}')).potions).toBe(BALANCE.potion.maxCarry);
  });

  it("survives storage that throws", () => {
    const boom = (): never => {
      throw new Error("denied");
    };
    expect(loadSave({ getItem: boom, setItem: boom })).toEqual(DEFAULT_SAVE);
    expect(() => writeSave({ setItem: boom }, DEFAULT_SAVE)).not.toThrow();
  });

  it("round-trips through storage under the save key", () => {
    const data: SaveData = {
      ...structuredClone(DEFAULT_SAVE),
      coins: 12,
      potions: 2,
      settings: { ...DEFAULT_SETTINGS, controls: "never", muted: true, textScale: 150 },
      progress: { ...DEFAULT_SAVE.progress, unlocked: 3 },
    };
    const map = new Map<string, string>();
    writeSave({ setItem: (k, v) => void map.set(k, v) }, data);
    expect(loadSave({ getItem: (k) => map.get(k) ?? null, setItem: () => {} })).toEqual(data);
    expect([...map.keys()]).toEqual(["spritestack-rpg-save"]);
  });

  it("never hands out the shared defaults", () => {
    loadSave(stored(null)).settings.muted = true;
    expect(DEFAULT_SAVE.settings.muted).toBe(false);
  });
});

describe("settings", () => {
  it("flips switches and cycles the touch controls mode and text size", () => {
    const s = DEFAULT_SETTINGS;
    expect(nextSetting(s, "muted")).toEqual({ ...s, muted: true });
    expect(nextSetting(s, "shake")).toEqual({ ...s, shake: false });
    const cycle = <K extends "controls" | "textScale">(key: K): unknown[] => {
      const seen: unknown[] = [s[key]];
      let next = s;
      for (let i = 0; i < 3; i++) seen.push((next = nextSetting(next, key))[key]);
      return seen;
    };
    expect(cycle("controls")).toEqual(["auto", "always", "never", "auto"]);
    expect(cycle("textScale")).toEqual([100, 125, 150, 100]);
  });

  it("reads defaults for anything missing or wrong", () => {
    expect(readSettings({})).toEqual(DEFAULT_SETTINGS);
    expect(readSettings({ textScale: 130, music: "no", assist: true })).toEqual({ ...DEFAULT_SETTINGS, assist: true });
  });
});
