import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { DEFAULT_SAVE, loadSave, writeSave, nextSetting } from "../src/save/save";
import type { SaveData } from "../src/types/shared";

const stored = (v: string | null): Pick<Storage, "getItem"> => ({ getItem: () => v });

describe("save", () => {
  it.each([null, "", "{oops", "[]", '{"version":99}'])("falls back on %s", (raw) => {
    expect(loadSave(stored(raw))).toEqual(DEFAULT_SAVE);
  });

  it("keeps valid fields of a partial save", () => {
    const d = loadSave(stored('{"version":1,"coins":70,"potions":-5}'));
    expect([d.coins, d.potions]).toEqual([70, DEFAULT_SAVE.potions]);
  });

  it("starts a new save with the configured potions", () => {
    expect(DEFAULT_SAVE.potions).toBe(BALANCE.potion.start);
  });

  it("caps potions at the carry limit", () => {
    expect(loadSave(stored('{"version":1,"potions":99}')).potions).toBe(3);
  });

  it("survives storage that throws", () => {
    const boom = (): never => {
      throw new Error("denied");
    };
    expect(loadSave({ getItem: boom })).toEqual(DEFAULT_SAVE);
    expect(() => writeSave({ setItem: boom }, DEFAULT_SAVE)).not.toThrow();
  });

  it("round-trips through storage under the save key", () => {
    const data: SaveData = {
      version: 1,
      coins: 12,
      potions: 2,
      settings: { controls: "never", muted: true, shake: false, flash: false },
    };
    const map = new Map<string, string>();
    writeSave({ setItem: (k, v) => void map.set(k, v) }, data);
    expect(loadSave({ getItem: (k) => map.get(k) ?? null })).toEqual(data);
    expect([...map.keys()]).toEqual(["spritestack-rpg-save"]);
  });

  it("never hands out the shared defaults", () => {
    loadSave(stored(null)).settings.muted = true;
    expect(DEFAULT_SAVE.settings.muted).toBe(false);
  });
});

describe("nextSetting", () => {
  it("flips switches and cycles the touch controls mode", () => {
    const s = DEFAULT_SAVE.settings;
    expect(nextSetting(s, "muted")).toEqual({ ...s, muted: true });
    expect(nextSetting(s, "shake")).toEqual({ ...s, shake: false });
    const modes = [s, nextSetting(s, "controls")];
    modes.push(nextSetting(modes[1]!, "controls"), nextSetting(nextSetting(modes[1]!, "controls"), "controls"));
    expect(modes.map((m) => m.controls)).toEqual(["auto", "always", "never", "auto"]);
  });
});
