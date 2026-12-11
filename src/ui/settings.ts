import { applySettings, nextSetting } from "../save/settings";
import type { App } from "../types/app";
import type { Settings } from "../types/shared";
import "./panels.css";

const onOff = (on: boolean): string => (on ? "On" : "Off");
const CONTROLS_LABEL = { auto: "Auto", always: "Always", never: "Never" } as const;
export const LABELS: { [K in keyof Settings]: (s: Settings) => string } = {
  controls: (s) => `Touch buttons: ${CONTROLS_LABEL[s.controls]}`,
  muted: (s) => `Sound effects: ${onOff(!s.muted)}`,
  music: (s) => `Music: ${onOff(s.music)}`,
  shake: (s) => `Screen shake: ${onOff(s.shake)}`,
  flash: (s) => `Flashes: ${onOff(s.flash)}`,
  reducedMotion: (s) => `Reduced motion: ${onOff(s.reducedMotion)}`,
  textScale: (s) => `Text size: ${s.textScale}%`,
  assist: (s) => `Assist mode: ${onOff(s.assist)}`,
};
/** The settings that are plain switches, and whether each one reads as on. The rest cycle through values. */
export const SWITCHES: { [K in keyof Settings]?: (s: Settings) => boolean } = {
  muted: (s) => !s.muted,
  music: (s) => s.music,
  shake: (s) => s.shake,
  flash: (s) => s.flash,
  reducedMotion: (s) => s.reducedMotion,
  assist: (s) => s.assist,
};

/** The settings panel in root; every press is applied and saved at once. Returns what removes it. */
export function openSettings(root: HTMLElement, app: App, close: () => void): () => void {
  const doc = root.ownerDocument;
  const before = doc.activeElement;
  const panel = doc.createElement("div");
  panel.className = "screen panel-screen settings";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "settings-title");
  const title = panel.appendChild(doc.createElement("h1"));
  title.id = "settings-title";
  title.textContent = "Settings";
  const menu = panel.appendChild(doc.createElement("div"));
  menu.className = "menu";
  const refresh = (button: HTMLButtonElement, key: keyof Settings): void => {
    const settings = app.save.settings;
    button.textContent = LABELS[key](settings);
    const isOn = SWITCHES[key];
    if (isOn) button.setAttribute("aria-checked", String(isOn(settings)));
  };
  const buttons = (Object.keys(LABELS) as (keyof Settings)[]).map((key) => {
    const button = menu.appendChild(doc.createElement("button"));
    button.type = "button";
    if (SWITCHES[key]) button.setAttribute("role", "switch");
    refresh(button, key);
    button.addEventListener("click", () => {
      const settings = (app.save.settings = nextSetting(app.save.settings, key));
      app.sfx.muted = settings.muted;
      app.music.muted = !settings.music;
      applySettings(settings, doc);
      app.persist();
      app.sfx.play("click");
      for (const [k, b] of buttons) refresh(b, k);
    });
    return [key, button] as const;
  });
  const back = menu.appendChild(doc.createElement("button"));
  back.type = "button";
  back.textContent = "Back";
  back.addEventListener("click", close);
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  root.appendChild(panel);
  buttons[0]?.[1].focus();
  return () => {
    panel.remove();
    if (before instanceof HTMLElement && before.isConnected) before.focus();
  };
}
