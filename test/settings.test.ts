import { describe, expect, it } from "vitest";
import { applySettings, DEFAULT_SETTINGS, nextSetting, readSettings } from "../src/save/settings";
import { LABELS, SWITCHES } from "../src/ui/settings";
import type { Settings } from "../src/types/shared";

function fakeDoc(): { doc: Document; vars: Map<string, string>; data: Record<string, string | undefined> } {
  const vars = new Map<string, string>();
  const data: Record<string, string | undefined> = {};
  const doc = { documentElement: { style: { setProperty: (k: string, v: string) => void vars.set(k, v) }, dataset: data } };
  return { doc: doc as unknown as Document, vars, data };
}

describe("applySettings", () => {
  it("puts the text scale and reduced motion on <html>", () => {
    const { doc, vars, data } = fakeDoc();
    applySettings({ ...DEFAULT_SETTINGS, textScale: 150, reducedMotion: true }, doc);
    expect(vars.get("--text-scale")).toBe("1.5");
    expect(data.reducedMotion).toBe("true");
    applySettings(DEFAULT_SETTINGS, doc);
    expect([vars.get("--text-scale"), data.reducedMotion]).toEqual(["1", "false"]);
  });
});

describe("settings", () => {
  it("cycles the text size 100, 125, 150, 100", () => {
    let s = DEFAULT_SETTINGS;
    const seen = [s.textScale];
    for (let i = 0; i < 3; i++) seen.push((s = nextSetting(s, "textScale")).textScale);
    expect(seen).toEqual([100, 125, 150, 100]);
  });

  it("reads {} as the defaults and fixes bad fields one by one", () => {
    expect(readSettings({})).toEqual(DEFAULT_SETTINGS);
    expect(readSettings({ textScale: 150, assist: true, shake: "yes", controls: "left" })).toEqual({
      ...DEFAULT_SETTINGS,
      textScale: 150,
      assist: true,
    });
  });

  it("labels every setting and flags exactly the switches", () => {
    const keys = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];
    expect(Object.keys(LABELS).sort()).toEqual([...keys].sort());
    expect(Object.keys(SWITCHES).sort()).toEqual(keys.filter((k) => k !== "controls" && k !== "textScale").sort());
    expect(LABELS.muted({ ...DEFAULT_SETTINGS, muted: true })).toBe("Sound effects: Off");
    expect(SWITCHES.muted!({ ...DEFAULT_SETTINGS, muted: true })).toBe(false);
  });
});
