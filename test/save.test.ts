import { describe, expect, it } from "vitest";
import { BALANCE } from "../src/config/balance";
import { LEVELS } from "../src/data/levels";
import { ITEMS } from "../src/config/shop";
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

  it("round-trips a save with everything the shop and the levels write", () => {
    const data: SaveData = {
      ...structuredClone(DEFAULT_SAVE),
      coins: 321,
      hero: "warden",
      heroes: ["knight", "warden"],
      sword: "thorn",
      swords: { iron: 3, thorn: 1, kingsbane: 0 },
      armor: 2,
      skills: { knight: 1, warden: 3, flameDancer: 2, paladin: 0, stormCaller: 0 },
      progress: { unlocked: 9, cleared: ["forest-01", "forest-02", "castle"], chests: { "forest-01": [0, 2] }, finished: true },
    };
    expect(loadSave(stored(JSON.stringify(data)))).toEqual(data);
  });

  it("fixes each bad field alone and keeps the rest", () => {
    const raw = {
      version: 2,
      coins: 40,
      hero: "warden", // not owned
      heroes: ["ghost"],
      sword: "kingsbane", // not owned
      swords: { thorn: 9, ghost: 1 },
      armor: "x",
      skills: { knight: 2, warden: -1 },
      progress: { unlocked: 99, cleared: ["forest-01", "forest-99", 5], chests: { "forest-01": [1, 1, -2, "a"], "forest-77": [0] }, finished: "yes" },
    };
    const d = loadSave(stored(JSON.stringify(raw)));
    expect(d.coins).toBe(40);
    expect([d.hero, d.heroes]).toEqual(["knight", ["knight"]]);
    expect([d.sword, d.swords, d.armor, d.skills]).toEqual(["iron", { iron: 0, thorn: 0 }, 0, { knight: 2, warden: 0, flameDancer: 0, paladin: 0, stormCaller: 0 }]);
    expect(d.progress).toEqual({ unlocked: LEVELS.length, cleared: ["forest-01"], chests: { "forest-01": [1] }, finished: false });
    expect(loadSave(stored('{"version":2,"progress":{"unlocked":0}}')).progress.unlocked).toBe(1);
  });

  it("keeps an owned, valid sword and hero", () => {
    const raw = { version: 2, hero: "warden", heroes: ["warden"], sword: "thorn", swords: { thorn: 2 } };
    const d = loadSave(stored(JSON.stringify(raw)));
    expect([d.hero, d.sword, d.swords]).toEqual(["warden", "thorn", { iron: 0, thorn: 2 }]);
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

describe("saves from before the Frozen Peaks", () => {
  const forest = Array.from({ length: 15 }, (_, i) => `forest-${String(i + 1).padStart(2, "0")}`);
  const before = (finished: boolean): string =>
    JSON.stringify({
      version: 2,
      coins: 321,
      potions: 2,
      hero: "warden",
      heroes: ["knight", "warden"],
      sword: "kingsbane",
      swords: { iron: 0, thorn: 2, kingsbane: 1 },
      armor: 2,
      skills: { knight: 1, warden: 2 },
      // Before the peaks, 16 open levels meant every forest level and the castle.
      progress: { unlocked: 16, cleared: finished ? [...forest, "castle"] : forest, chests: { "forest-15": [0, 1], ...(finished && { castle: [0] }) }, finished },
    });

  it.each([false, true])("opens the peaks next and keeps everything earned (castle cleared: %s)", (finished) => {
    const d = loadSave(stored(before(finished)));
    const open = LEVELS.slice(0, d.progress.unlocked).map((l) => l.id);
    expect(open.at(-1)).toBe("peaks-01");
    expect(open).not.toContain("castle");
    expect(d.progress.cleared).toEqual(finished ? [...forest, "castle"] : forest);
    expect(d.progress.chests).toEqual({ "forest-15": [0, 1], ...(finished && { castle: [0] }) });
    expect(d.progress.finished).toBe(finished);
    expect([d.coins, d.potions, d.hero, d.heroes, d.sword, d.swords, d.armor, d.skills]).toEqual([
      321, 2, "warden", ["knight", "warden"], "kingsbane", { iron: 0, thorn: 2, kingsbane: 1 }, 2, { knight: 1, warden: 2, flameDancer: 0, paladin: 0, stormCaller: 0 },
    ]);
  });
});

describe("saves from before the shop expansion", () => {
  it("load with every new field at its default and nothing owned lost", () => {
    const old = { version: 2, coins: 50, potions: 1, hero: "warden", heroes: ["knight", "warden"], sword: "thorn", swords: { iron: 1, thorn: 2 }, armor: 2, skills: { knight: 1, warden: 2 } };
    const d = loadSave(stored(JSON.stringify(old)));
    expect([d.coins, d.hero, d.heroes, d.sword, d.swords, d.armor]).toEqual([50, "warden", ["knight", "warden"], "thorn", { iron: 1, thorn: 2 }, 2]);
    expect(d.skills).toEqual({ knight: 1, warden: 2, flameDancer: 0, paladin: 0, stormCaller: 0 });
    expect([d.armors, d.wornArmor, d.items, d.item, d.accessories, d.accessory]).toEqual([[], null, {}, null, [], null]);
  });

  it("round-trips every new field", () => {
    const data: SaveData = {
      ...structuredClone(DEFAULT_SAVE),
      hero: "paladin",
      heroes: ["knight", "paladin"],
      sword: "ember",
      swords: { iron: 0, ember: 2 },
      armors: ["fireArmor", "coldArmor"],
      wornArmor: "fireArmor",
      items: { bomb: 3, antidote: 1 },
      item: "bomb",
      accessories: ["coinRing"],
      accessory: "coinRing",
      skills: { knight: 0, warden: 0, flameDancer: 0, paladin: 3, stormCaller: 0 },
    };
    expect(loadSave(stored(JSON.stringify(data)))).toEqual(data);
  });

  it("drops bad new fields alone", () => {
    const raw = { version: 2, coins: 9, armors: ["coldArmor", "ghost"], wornArmor: "poisonArmor", items: { bomb: 99, tonic: -1, ghost: 2 }, item: "ghost", accessories: "x", accessory: "coinRing" };
    const d = loadSave(stored(JSON.stringify(raw)));
    expect([d.coins, d.armors, d.wornArmor, d.items, d.item, d.accessories, d.accessory]).toEqual([9, ["coldArmor"], null, { bomb: ITEMS.bomb.maxCarry }, null, [], null]);
  });
});

describe("saves from before the Scorched Desert", () => {
  it.each([false, true])("opens the desert next and keeps everything earned (castle cleared: %s)", (finished) => {
    const cleared = [...LEVELS.filter((l) => l.biome === "cursedForest" || l.biome === "frozenPeaks").map((l) => l.id), ...(finished ? ["castle"] : [])];
    // Before the desert, 36 open levels meant forest, peaks and the castle.
    const raw = { version: 2, coins: 500, progress: { unlocked: 36, cleared, chests: { "peaks-20": [0] }, finished } };
    const d = loadSave(stored(JSON.stringify(raw)));
    const open = LEVELS.slice(0, d.progress.unlocked).map((l) => l.id);
    expect(open.at(-1)).toBe("desert-01");
    expect(open).not.toContain("castle");
    expect(d.progress).toEqual(raw.progress);
    expect(d.coins).toBe(500);
  });
});

describe("saves from before the Sunken Crypt", () => {
  it.each([false, true])("opens the crypt next and keeps everything earned (castle cleared: %s)", (finished) => {
    const cleared = [...LEVELS.filter((l) => l.biome !== "sunkenCrypt" && l.biome !== "castle").map((l) => l.id), ...(finished ? ["castle"] : [])];
    // Before the crypt, 56 open levels meant forest, peaks, desert and the castle.
    const raw = { version: 2, coins: 500, progress: { unlocked: 56, cleared, chests: { "desert-20": [0] }, finished } };
    const d = loadSave(stored(JSON.stringify(raw)));
    const open = LEVELS.slice(0, d.progress.unlocked).map((l) => l.id);
    expect(open.at(-1)).toBe("crypt-01");
    expect(open).not.toContain("castle");
    expect(d.progress).toEqual(raw.progress);
    expect(d.coins).toBe(500);
  });
});
