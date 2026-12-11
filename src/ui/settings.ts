import { applySettings, nextSetting } from "../save/settings";
import type { App } from "../types/app";
import type { Settings } from "../types/shared";

const onOff = (on: boolean): string => (on ? "On" : "Off");
const CONTROLS_LABEL = { auto: "Auto", always: "Always", never: "Never" } as const;
const LABELS: { [K in keyof Settings]: (s: Settings) => string } = {
  controls: (s) => `Touch buttons: ${CONTROLS_LABEL[s.controls]}`,
  muted: (s) => `Sound effects: ${onOff(!s.muted)}`,
  music: (s) => `Music: ${onOff(s.music)}`,
  shake: (s) => `Screen shake: ${onOff(s.shake)}`,
  flash: (s) => `Flashes: ${onOff(s.flash)}`,
  reducedMotion: (s) => `Reduced motion: ${onOff(s.reducedMotion)}`,
  textScale: (s) => `Text size: ${s.textScale}%`,
  assist: (s) => `Assist mode: ${onOff(s.assist)}`,
};

/** The settings panel in root; every press is applied and saved at once. Returns what removes it. */
// shortcut: a plain list of buttons; the settings stream lays out the real screen.
export function openSettings(root: HTMLElement, app: App, close: () => void): () => void {
  const doc = root.ownerDocument;
  const panel = doc.createElement("div");
  panel.className = "screen";
  panel.setAttribute("role", "dialog");
  panel.appendChild(doc.createElement("h1")).textContent = "Settings";
  const menu = panel.appendChild(doc.createElement("div"));
  menu.className = "menu";
  const buttons = (Object.keys(LABELS) as (keyof Settings)[]).map((key) => {
    const button = menu.appendChild(doc.createElement("button"));
    button.type = "button";
    button.textContent = LABELS[key](app.save.settings);
    button.addEventListener("click", () => {
      const settings = (app.save.settings = nextSetting(app.save.settings, key));
      app.sfx.muted = settings.muted;
      app.music.muted = !settings.music;
      applySettings(settings, doc);
      app.persist();
      for (const [k, b] of buttons) b.textContent = LABELS[k](settings);
    });
    return [key, button] as const;
  });
  const back = menu.appendChild(doc.createElement("button"));
  back.type = "button";
  back.textContent = "Back";
  back.addEventListener("click", close);
  root.appendChild(panel);
  menu.querySelector("button")?.focus();
  return () => panel.remove();
}
