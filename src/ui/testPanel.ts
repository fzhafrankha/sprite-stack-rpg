import { TEST_MODE } from "../config/testMode";
import { CUTSCENES } from "../data/cutscenes";
import { BIOMES, firstLevelOf } from "../data/levels";
import type { Router } from "../flow/router";
import { FrameStats, ownEverything } from "../game/testMode";
import type { LevelScene } from "../scenes/LevelScene";
import { DEFAULT_SAVE } from "../save/save";
import type { App } from "../types/app";
import type { CutsceneId } from "../types/flow";
import { button, el } from "./dom";
import { levelName } from "./mapScreen";
import "./testPanel.css";

/** Opens and closes the panel from a keyboard. */
const KEY = "Backquote";

/** The frame counter; returns its on/off switch and a way to forget the frames measured so far. */
function frameCounter(parent: HTMLElement): { toggle(): boolean; reset(): void } {
  const line = el(parent, "p", "test-fps");
  line.hidden = true;
  let stats = new FrameStats();
  let last = 0;
  let shownAt = 0;
  const tick = (now: number): void => {
    if (line.hidden) return;
    // The gap after a hidden tab is not a frame.
    if (last) stats.add(now - last);
    last = document.hidden ? 0 : now;
    if (now - shownAt >= TEST_MODE.fpsRefreshMs) {
      shownAt = now;
      const { fps, ms, worst } = stats.read();
      line.textContent = `${fps} fps · ${ms.toFixed(1)} ms · worst ${worst.toFixed(1)} ms`;
    }
    requestAnimationFrame(tick);
  };
  const reset = (): void => {
    stats = new FrameStats();
    last = 0;
  };
  document.addEventListener("visibilitychange", () => (last = 0));
  return {
    reset,
    toggle: () => {
      line.hidden = !line.hidden;
      line.textContent = "";
      reset();
      if (!line.hidden) requestAnimationFrame(tick);
      return !line.hidden;
    },
  };
}

/** The Test button and its panel. Only installed with `?test` in the address. */
export function installTestPanel(app: App, level: LevelScene, router: Router, ready: () => boolean): void {
  const root = el(document.body, "div", "test-mode");
  const counter = frameCounter(root);
  const opener = el(root, "button", "test-open", "Test");
  opener.type = "button";
  // Out of the Tab order and never given focus back, so a held Space cannot press it mid-fight.
  opener.tabIndex = -1;
  opener.setAttribute("aria-keyshortcuts", KEY);
  let close: (() => void) | null = null;
  let fpsOn = false;
  /** The save changed, so the screen underneath is out of date. */
  let dirty = false;

  const build = (done: () => void): (() => void) => {
    const before = document.activeElement;
    const under = ["screen", "controls"].map((id) => document.getElementById(id)!);
    const panel = el(root, "div", "test-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Test mode");
    el(panel, "h1", "", "Test mode");
    const note = el(panel, "p");
    note.setAttribute("aria-live", "polite");
    const menu = el(panel, "div", "menu");
    const inLevel = level.getState() !== null;

    /** A button that acts and then closes the panel. */
    const act = (label: string, run: () => void): HTMLButtonElement =>
      button(menu, app, label, () => {
        done();
        run();
      });
    /** A list of targets with a Go button beside it. */
    const picker = (label: string, fill: (select: HTMLSelectElement) => void, run: (value: string) => void): void => {
      const row = el(menu, "div", "test-row");
      const select = el(row, "select");
      select.setAttribute("aria-label", label);
      fill(select);
      button(row, app, label, () => {
        done();
        run(select.value);
      });
    };
    const option = (parent: HTMLElement, value: string, text: string): void => {
      el(parent, "option", "", text).value = value;
    };
    const toggle = (label: string, on: boolean, flip: () => boolean): void => {
      const b = button(menu, app, "", () => show(flip()));
      b.setAttribute("role", "switch");
      const show = (now: boolean): void => {
        b.textContent = `${label}: ${now ? "On" : "Off"}`;
        b.setAttribute("aria-checked", String(now));
      };
      show(on);
    };
    const changed = (message: string): void => {
      dirty = true;
      app.persist();
      note.textContent = message;
    };

    picker(
      "Go to level",
      (select) => {
        for (const biome of BIOMES) {
          const group = el(select, "optgroup");
          group.label = biome.name;
          const first = firstLevelOf(biome);
          biome.levels.forEach((_, i) => option(group, String(first + i), levelName(first + i)));
        }
      },
      (value) => app.go({ kind: "level", level: Number(value) }),
    );
    picker(
      "Play scene",
      (select) => Object.keys(CUTSCENES).forEach((id) => option(select, id, id)),
      (id) => app.go({ kind: "cutscene", id: id as CutsceneId, then: { kind: "map" } }),
    );
    button(menu, app, `Add ${TEST_MODE.coins} coins`, () => {
      app.save.coins += TEST_MODE.coins;
      changed(`Coins: ${app.save.coins}`);
    });
    button(menu, app, "Unlock and own everything", () => {
      // In place: the running level keeps a reference to the save.
      Object.assign(app.save, ownEverything(app.save));
      level.testRestock();
      changed("All owned. New gear applies from the next level start.");
    });
    toggle("God mode", level.god, () => {
      level.setGod(!level.god);
      return level.god;
    });
    toggle("FPS counter", fpsOn, () => (fpsOn = counter.toggle()));
    for (const [label, run] of [
      ["Restore HP", () => level.testHeal()],
      ["Clear arena", () => level.testClearArena()],
      ["Win level", () => level.devWin()],
    ] as const) {
      act(label, run).disabled = !inLevel;
    }
    button(menu, app, "Reset test save", () => {
      app.save = structuredClone(DEFAULT_SAVE);
      app.persist();
      // A reload applies every setting and screen afresh; the address keeps ?test.
      window.location.reload();
    });
    button(panel, app, "Close", done, "test-close");

    opener.hidden = true;
    for (const e of under) e.inert = true;
    panel.querySelector("select")!.focus();
    return () => {
      close = null;
      panel.remove();
      opener.hidden = false;
      for (const e of under) e.inert = false;
      if (before instanceof HTMLElement && before.isConnected && before !== opener) before.focus();
      else opener.blur();
      counter.reset();
      if (dirty) {
        dirty = false;
        // After the router has finished closing, so the redrawn screen keeps the focus.
        queueMicrotask(router.refresh);
      }
    };
  };

  const open = (): void => {
    if (!close && ready()) close = router.overlay(build);
  };
  opener.addEventListener("click", open);
  // Registered before any panel's own key filter, so the same key also closes.
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code !== KEY || e.repeat) return;
      if (close) close();
      else open();
    },
    { capture: true },
  );
}
