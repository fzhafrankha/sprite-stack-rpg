import type { InputState } from "../input/InputState";
import type { StatusId, StatusView } from "../types/status";
import { el } from "./dom";

/** What covers the game. The level end screens belong to the router. */
export type HudScreen = "none" | "pause" | "rotate";

/** Pointer id for menu presses; real pointers are never negative. */
const MENU_POINTER = -1;

/** A level bar moves in this many steps, so a slowly building effect does not touch the DOM every frame. */
const STATUS_STEPS = 20;

/** A shape per status, so each reads apart without its colour: drop, flame, down arrows, snowflake. */
const STATUS_ICON: Record<StatusId, string> = {
  poison: "M8 1C8 1 3 7 3 10.5a5 5 0 0 0 10 0C13 7 8 1 8 1Z",
  burn: "M9 1c1 4 4 5 4 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3C6 6 7 3 9 1Z",
  slow: "M2 2h12L8 8ZM2 8h12l-6 6Z",
  cold: "M7 1h2v5l4-3 1 2-4 3 4 3-1 2-4-3v5H7v-5l-4 3-1-2 4-3-4-3 1-2 4 3Z",
  root: "M3 15V8h2v7ZM7 15V4h2v11ZM11 15V8h2v7Z",
  dark: "M10 1a7 7 0 1 0 5 11A6 6 0 0 1 10 1Z",
  heat: "M8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM7 0h2v3H7ZM7 13h2v3H7ZM0 7h3v2H0ZM13 7h3v2h-3Z",
};

/** What the status list currently shows. */
export interface StatusShown {
  ids: StatusId[];
  steps: number[];
}

/**
 * Records `views` in `shown` and says what has to be redrawn: the chips, their bars, or nothing.
 * Called every frame, so it allocates nothing.
 */
export function statusChange(shown: StatusShown, views: readonly StatusView[]): "list" | "levels" | "none" {
  let change: "list" | "levels" | "none" = "none";
  if (views.length !== shown.ids.length) {
    change = "list";
    shown.ids.length = shown.steps.length = views.length;
  }
  for (let i = 0; i < views.length; i++) {
    const { id, level } = views[i]!;
    const step = Math.round(Math.min(1, Math.max(0, level)) * STATUS_STEPS);
    if (id !== shown.ids[i]) change = "list";
    else if (step !== shown.steps[i] && change === "none") change = "levels";
    shown.ids[i] = id;
    shown.steps[i] = step;
  }
  return change;
}

const MARKUP = `
  <div class="stats">
    <div class="hp" role="meter" aria-label="Health" aria-valuemin="0"><div class="chunk"></div><div class="fill"></div><span></span></div>
    <span data-stat="coins"></span>
    <span data-stat="potions"></span>
    <span data-stat="item"></span>
    <span data-stat="skill"></span>
    <span data-stat="buffs"></span>
    <ul class="status" aria-label="Status effects" aria-live="polite"></ul>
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
  private readonly statusShown: StatusShown = { ids: [], steps: [] };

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

  set(v: {
    hp: number;
    chunk: number;
    maxHp: number;
    potions: number;
    coins: number;
    skillReadyIn: number;
    /** The consumable in the item slot, or null without one. */
    item: { name: string; count: number } | null;
    /** Time left of the paladin's shield, the strength tonic and the hot drink. */
    shieldMs: number;
    tonicMs: number;
    warmMs: number;
  }): void {
    const width = `${(v.chunk / v.maxHp) * 100}%`;
    if (width !== this.chunkWidth) this.find(".chunk").style.width = this.chunkWidth = width;
    const seconds = Math.ceil(v.skillReadyIn / 1000);
    const item = v.item ? `${v.item.name} ${v.item.count}` : "";
    let buffs = "";
    for (const [name, ms] of [["Shield", v.shieldMs], ["Strength", v.tonicMs], ["Warm", v.warmMs]] as const) {
      if (ms > 0) buffs += `${buffs && " · "}${name} ${Math.ceil(ms / 1000)}s`;
    }
    const next = [v.hp, v.maxHp, v.potions, v.coins, seconds, item, buffs].join();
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
    this.find('[data-stat="item"]').textContent = item;
    this.find('[data-stat="buffs"]').textContent = buffs;
    const use = this.root.ownerDocument.querySelector<HTMLElement>('#controls [data-action="item"]');
    if (use) {
      use.hidden = !v.item;
      use.textContent = item;
    }
    const potion = this.root.ownerDocument.querySelector('#controls [data-action="potion"]');
    if (potion) potion.textContent = `Potion ${v.potions}`;
  }

  /**
   * The hero's statuses, each an icon, a label and a level bar, never colour alone. Called every frame: it only
   * touches the DOM when the list or a bar's step changes.
   */
  status(views: readonly StatusView[]): void {
    const change = statusChange(this.statusShown, views);
    if (change === "none") return;
    const list = this.find(".status");
    if (change === "list") {
      list.replaceChildren();
      for (const { id, label } of views) {
        const chip = el(list, "li");
        chip.dataset.status = id;
        chip.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${STATUS_ICON[id]}"/></svg><span></span><div role="meter" aria-valuemin="0" aria-valuemax="100"><div class="fill"></div></div>`;
        chip.querySelector("span")!.textContent = label;
        chip.querySelector('[role="meter"]')!.setAttribute("aria-label", label);
      }
    }
    for (let i = 0; i < views.length; i++) {
      const percent = (this.statusShown.steps[i]! * 100) / STATUS_STEPS;
      const meter = list.children[i]!.querySelector<HTMLElement>('[role="meter"]')!;
      meter.setAttribute("aria-valuenow", String(percent));
      meter.querySelector<HTMLElement>(".fill")!.style.width = `${percent}%`;
    }
  }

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
