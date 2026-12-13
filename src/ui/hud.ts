import type { InputState } from "../input/InputState";
import type { StatusView } from "../types/status";

/** What covers the game. The level end screens belong to the router. */
export type HudScreen = "none" | "pause" | "rotate";

/** Pointer id for menu presses; real pointers are never negative. */
const MENU_POINTER = -1;

const MARKUP = `
  <div class="stats">
    <div class="hp" role="meter" aria-label="Health" aria-valuemin="0"><div class="chunk"></div><div class="fill"></div><span></span></div>
    <span data-stat="coins"></span>
    <span data-stat="potions"></span>
    <span data-stat="skill"></span>
  </div>
  <p class="objective" aria-live="polite"></p>
  <div class="boss" role="meter" hidden><span></span><div class="fill"></div></div>
  <div class="overlay" hidden>
    <div class="panel" role="dialog" aria-modal="true" aria-labelledby="hud-title" tabindex="-1">
      <h2 id="hud-title"></h2>
      <p></p>
      <div class="menu">
        <button type="button" data-cmd="resume">Resume</button>
        <button type="button" data-cmd="restart">Restart</button>
        <button type="button" data-cmd="settings">Settings</button>
        <button type="button" data-cmd="quit">Quit to map</button>
      </div>
    </div>
  </div>`;

/** Status readout, objective, boss bar and the pause menu, as HTML over the canvas. */
export class Hud {
  onRestart: () => void = () => {};
  onSettings: () => void = () => {};
  onQuit: () => void = () => {};
  private screen: HudScreen = "none";
  private shown = "";
  private chunkWidth = "";
  private bossShown = "";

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
      else if (cmd === "settings") this.onSettings();
      else if (cmd === "quit") this.onQuit();
    });
  }

  set(v: { hp: number; chunk: number; maxHp: number; potions: number; coins: number; skillReadyIn: number }): void {
    const width = `${(v.chunk / v.maxHp) * 100}%`;
    if (width !== this.chunkWidth) this.find(".chunk").style.width = this.chunkWidth = width;
    const seconds = Math.ceil(v.skillReadyIn / 1000);
    const next = [v.hp, v.maxHp, v.potions, v.coins, seconds].join();
    if (next === this.shown) return;
    this.shown = next;
    const meter = this.find(".hp");
    meter.setAttribute("aria-valuemax", String(v.maxHp));
    meter.setAttribute("aria-valuenow", String(v.hp));
    this.find(".hp .fill").style.width = `${(v.hp / v.maxHp) * 100}%`;
    this.find(".hp span").textContent = `${v.hp} / ${v.maxHp}`;
    this.find('[data-stat="coins"]').textContent = `Coins ${v.coins}`;
    this.find('[data-stat="potions"]').textContent = `Potions ${v.potions}`;
    this.find('[data-stat="skill"]').textContent = seconds > 0 ? `Skill ${seconds}s` : "Skill ready";
    const potion = this.root.ownerDocument.querySelector('#controls [data-action="potion"]');
    if (potion) potion.textContent = `Potion ${v.potions}`;
  }

  /**
   * The hero's statuses, each a label with its level, never colour alone. Called every frame: it must only touch
   * the DOM when the list changes. shortcut: a stub that shows nothing; the flow stream fills it in.
   */
  status(_views: readonly StatusView[]): void {}

  /** What the player should do now; empty hides it. */
  objective(text: string): void {
    const line = this.find(".objective");
    if (line.textContent !== text) line.textContent = text;
  }

  /** The boss bar, or null to hide it. */
  boss(v: { name: string; hp: number; maxHp: number } | null): void {
    const next = v ? [v.name, v.hp, v.maxHp].join() : "";
    if (next === this.bossShown) return;
    this.bossShown = next;
    const bar = this.find(".boss");
    bar.hidden = !v;
    if (!v) return;
    bar.setAttribute("aria-label", v.name);
    bar.setAttribute("aria-valuemax", String(v.maxHp));
    bar.setAttribute("aria-valuenow", String(v.hp));
    this.find(".boss span").textContent = v.name;
    this.find(".boss .fill").style.width = `${(v.hp / v.maxHp) * 100}%`;
  }

  show(screen: HudScreen): void {
    if (screen === this.screen) return;
    this.screen = screen;
    // A button that keeps focus after its menu closes would swallow the next Space.
    (this.root.ownerDocument.activeElement as HTMLElement | null)?.blur();
    const overlay = this.find(".overlay");
    overlay.hidden = screen === "none";
    if (screen === "none") return;
    this.find("h2").textContent = screen === "pause" ? "Paused" : "Rotate your device";
    this.find(".panel p").textContent = screen === "rotate" ? "This game plays in landscape." : "";
    for (const button of this.root.querySelectorAll<HTMLElement>("[data-cmd]")) button.hidden = screen === "rotate";
    // Focus the dialog, not a button: a held Space must not press one the moment it appears.
    this.find(".panel").focus();
  }

  /** Hides the in-level readouts and the touch controls (pause button included), for screens outside a level. */
  visible(on: boolean): void {
    this.root.hidden = !on;
    const controls = this.root.ownerDocument.getElementById("controls");
    if (controls) controls.hidden = !on;
  }

  private find(selector: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(selector)!;
  }
}
