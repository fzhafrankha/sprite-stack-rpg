import type { InputState } from "../input/InputState";
import type { SaveData } from "../types/shared";

export type HudScreen = "none" | "pause" | "win" | "dead" | "rotate";
type SettingKey = keyof SaveData["settings"];

/** Pointer id for menu presses; real pointers are never negative. */
const MENU_POINTER = -1;

const MARKUP = `
  <div class="stats">
    <div class="hp" role="meter" aria-label="Health" aria-valuemin="0"><div class="chunk"></div><div class="fill"></div><span></span></div>
    <span data-stat="coins"></span>
    <span data-stat="potions"></span>
    <span data-stat="skill"></span>
  </div>
  <div class="overlay" hidden>
    <div class="panel" role="dialog" aria-modal="true" aria-labelledby="hud-title" tabindex="-1">
      <h2 id="hud-title"></h2>
      <p></p>
      <div class="menu">
        <button type="button" data-cmd="resume">Resume</button>
        <button type="button" data-cmd="restart"></button>
        <button type="button" data-cmd="controls"></button>
        <button type="button" data-cmd="muted"></button>
        <button type="button" data-cmd="shake"></button>
        <button type="button" data-cmd="flash"></button>
      </div>
    </div>
  </div>`;

const TITLES: Record<Exclude<HudScreen, "none">, string> = {
  pause: "Paused",
  win: "Level cleared!",
  dead: "You fell",
  rotate: "Rotate your device",
};

const RESTART_LABEL: Record<Exclude<HudScreen, "none">, string> = {
  pause: "Restart",
  win: "Play again",
  dead: "Retry",
  rotate: "",
};

const CONTROLS_LABEL = { auto: "Auto", always: "Always", never: "Never" } as const;

/** Status readout and menus as HTML over the canvas. */
export class Hud {
  onRestart: () => void = () => {};
  onSetting: (key: SettingKey) => void = () => {};
  private screen: HudScreen = "none";
  private shown = "";
  private coins = 0;
  private chunkWidth = "";

  constructor(
    private readonly root: HTMLElement,
    input: InputState,
  ) {
    root.innerHTML = MARKUP;
    root.addEventListener("click", (e) => {
      const cmd = (e.target as Element).closest<HTMLElement>("[data-cmd]")?.dataset.cmd;
      if (cmd === "resume") {
        input.press("pause", MENU_POINTER);
        input.release(MENU_POINTER);
      } else if (cmd === "restart") this.onRestart();
      else if (cmd) this.onSetting(cmd as SettingKey);
    });
  }

  set(v: { hp: number; chunk: number; maxHp: number; potions: number; coins: number; skillReadyIn: number }): void {
    const width = `${(v.chunk / v.maxHp) * 100}%`;
    if (width !== this.chunkWidth) this.find(".chunk").style.width = this.chunkWidth = width;
    const seconds = Math.ceil(v.skillReadyIn / 1000);
    const next = [v.hp, v.maxHp, v.potions, v.coins, seconds].join();
    if (next === this.shown) return;
    this.shown = next;
    this.coins = v.coins;
    const meter = this.find(".hp");
    meter.setAttribute("aria-valuemax", String(v.maxHp));
    meter.setAttribute("aria-valuenow", String(v.hp));
    this.find(".fill").style.width = `${(v.hp / v.maxHp) * 100}%`;
    this.find(".hp span").textContent = `${v.hp} / ${v.maxHp}`;
    this.find('[data-stat="coins"]').textContent = `Coins ${v.coins}`;
    this.find('[data-stat="potions"]').textContent = `Potions ${v.potions}`;
    this.find('[data-stat="skill"]').textContent = seconds > 0 ? `Skill ${seconds}s` : "Skill ready";
    const potion = this.root.ownerDocument.querySelector('#controls [data-action="potion"]');
    if (potion) potion.textContent = `Potion ${v.potions}`;
  }

  settings(s: SaveData["settings"]): void {
    const onOff = (on: boolean): string => (on ? "On" : "Off");
    this.find('[data-cmd="controls"]').textContent = `Touch buttons: ${CONTROLS_LABEL[s.controls]}`;
    this.find('[data-cmd="muted"]').textContent = `Sound: ${onOff(!s.muted)}`;
    this.find('[data-cmd="shake"]').textContent = `Screen shake: ${onOff(s.shake)}`;
    this.find('[data-cmd="flash"]').textContent = `Flashes: ${onOff(s.flash)}`;
  }

  show(screen: HudScreen): void {
    if (screen === this.screen) return;
    this.screen = screen;
    // A button that keeps focus after its menu closes would swallow the next Space.
    (this.root.ownerDocument.activeElement as HTMLElement | null)?.blur();
    const overlay = this.find(".overlay");
    overlay.hidden = screen === "none";
    if (screen === "none") return;

    this.find("h2").textContent = TITLES[screen];
    this.find("p").textContent =
      screen === "rotate" ? "This game plays in landscape." : screen === "pause" ? "" : `Coins ${this.coins}`;
    for (const button of this.root.querySelectorAll<HTMLElement>("[data-cmd]")) {
      const cmd = button.dataset.cmd;
      button.hidden = screen === "rotate" || (screen !== "pause" && cmd !== "restart");
      if (cmd === "restart") button.textContent = RESTART_LABEL[screen];
    }
    // Focus the dialog, not a button: a held Space must not press one the moment it appears.
    this.find(".panel").focus();
  }

  private find(selector: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(selector)!;
  }
}
