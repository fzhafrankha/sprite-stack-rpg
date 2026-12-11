import type { ControlsMode, Settings } from "../types/shared";

const CONTROLS: readonly ControlsMode[] = ["auto", "always", "never"];
const TEXT_SCALES: readonly Settings["textScale"][] = [100, 125, 150];

export const DEFAULT_SETTINGS: Settings = {
  controls: "auto",
  muted: false,
  music: true,
  shake: true,
  flash: true,
  reducedMotion: false,
  textScale: 100,
  assist: false,
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function pick<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((option) => option === value) ?? fallback;
}

/** Never throws: each field that is missing or invalid falls back to its default. */
export function readSettings(raw: unknown): Settings {
  const r = asRecord(raw);
  const d = DEFAULT_SETTINGS;
  const flag = (key: keyof Settings & ("muted" | "music" | "shake" | "flash" | "reducedMotion" | "assist")): boolean =>
    typeof r[key] === "boolean" ? r[key] : d[key];
  return {
    controls: pick(r.controls, CONTROLS, d.controls),
    muted: flag("muted"),
    music: flag("music"),
    shake: flag("shake"),
    flash: flag("flash"),
    reducedMotion: flag("reducedMotion"),
    textScale: pick(r.textScale, TEXT_SCALES, d.textScale),
    assist: flag("assist"),
  };
}

/** The next value when the menu button for this setting is pressed. */
export function nextSetting(s: Settings, key: keyof Settings): Settings {
  const after = <T>(list: readonly T[], value: T): T => list[(list.indexOf(value) + 1) % list.length]!;
  if (key === "controls") return { ...s, controls: after(CONTROLS, s.controls) };
  if (key === "textScale") return { ...s, textScale: after(TEXT_SCALES, s.textScale) };
  return { ...s, [key]: !s[key] };
}

/** Puts the settings the page itself shows onto <html>: text size and reduced motion. */
export function applySettings(s: Settings, doc: Document): void {
  const root = doc.documentElement;
  root.style.setProperty("--text-scale", String(s.textScale / 100));
  root.dataset.reducedMotion = String(s.reducedMotion);
}
