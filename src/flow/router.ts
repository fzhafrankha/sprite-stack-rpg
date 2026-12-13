import type Phaser from "phaser";
import type { App } from "../types/app";
import type { Screen } from "../types/flow";
import { renderScreen } from "../ui/screens";
import { openSettings } from "../ui/settings";
import { trackFor } from "./flow";
import { installKeyGuard } from "./keyGuard";

/** Scenes that show a screen; exactly one runs at a time. */
const SCENES = ["level", "menu", "cutscene"] as const;

export interface Router {
  /** Behind app.go: swaps the Phaser scene and the HTML screen, and picks the music. */
  go(screen: Screen): void;
  /** Opens the settings panel over the pause menu. The level stays frozen and gets no key until it closes. */
  settings(): void;
  /**
   * The same freeze for any panel over any screen: `open` shows it and returns what removes it.
   * Returns what closes it, or null while another panel is open.
   */
  overlay(open: (close: () => void) => () => void): (() => void) | null;
  /** Draws a menu screen again after the save changed under it; a level or a scene is left running. */
  refresh(): void;
}

export function createRouter(game: Phaser.Game, app: App): Router {
  const root = document.getElementById("screen");
  const hud = document.getElementById("hud");
  if (!root || !hud) throw new Error("Missing #screen or #hud element");
  const guard = installKeyGuard(root, hud);
  let close = (): void => {};
  let closeSettings: (() => void) | null = null;
  let queued: Screen | null = null;
  let routing = false;
  let current: Screen | null = null;

  const overlay: Router["overlay"] = (open) => {
    if (closeSettings) return null;
    guard.arm();
    const frozen = SCENES.filter((key) => game.scene.isActive(key));
    for (const key of frozen) game.scene.pause(key);
    // Capture on the window, so no listener added after this one, the controls included, sees the key.
    const onKey = (e: KeyboardEvent): void => {
      e.stopImmediatePropagation();
      if (e.key === "Escape" && !e.repeat) closeSettings?.();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    const remove = open(() => closeSettings?.());
    // The pause menu under the panel takes no focus and no press.
    hud.inert = true;
    closeSettings = () => {
      closeSettings = null;
      window.removeEventListener("keydown", onKey, { capture: true });
      // Before remove(), which gives the focus back to the pause menu.
      hud.inert = false;
      remove();
      guard.arm();
      app.controls.reset();
      for (const key of frozen) game.scene.resume(key);
    };
    return closeSettings;
  };

  const settings = (): void => void overlay((done) => openSettings(root, app, done));

  const show = (screen: Screen): void => {
    current = screen;
    closeSettings?.();
    close();
    // Keys still held from the screen before must not press this screen's buttons.
    guard.arm();
    for (const key of SCENES) game.scene.stop(key);
    app.controls.reset();
    // Hides the touch controls too, so a menu has no pause button.
    app.hud.visible(screen.kind === "level");
    const track = trackFor(screen);
    if (track) app.music.play(track);
    // The story is over once its ending screen is reached.
    if (screen.kind === "ending" && !app.save.progress.finished) {
      app.save.progress.finished = true;
      app.persist();
    }
    if (screen.kind === "level") game.scene.start("level", { level: screen.level });
    else game.scene.start(screen.kind === "cutscene" ? "cutscene" : "menu", { screen });
    close = renderScreen(root, screen, app);
  };

  const go = (screen: Screen): void => {
    // A scene may leave from inside its own create(), while show() is still running:
    // that screen waits for this one to be up, so its panel and scene are the ones torn down.
    queued = screen;
    if (routing) return;
    routing = true;
    try {
      while (queued) {
        const following: Screen = queued;
        queued = null;
        show(following);
      }
    } finally {
      routing = false;
    }
  };

  const refresh = (): void => {
    if (current && current.kind !== "level" && current.kind !== "cutscene") go(current);
  };

  return { go, settings, overlay, refresh };
}
