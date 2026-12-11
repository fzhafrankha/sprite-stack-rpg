import type Phaser from "phaser";
import type { App } from "../types/app";
import type { Screen } from "../types/flow";
import { renderScreen } from "../ui/screens";

/** Scenes that show a screen; exactly one runs at a time. */
const SCENES = ["level", "menu", "cutscene"] as const;

/** Returns the function behind app.go: it swaps the Phaser scene and the HTML screen. */
export function createRouter(game: Phaser.Game, app: App): (s: Screen) => void {
  const root = document.getElementById("screen");
  if (!root) throw new Error("Missing #screen element");
  let close = (): void => {};
  return (screen) => {
    close();
    for (const key of SCENES) game.scene.stop(key);
    app.controls.reset();
    app.hud.visible(screen.kind === "level");
    if (screen.kind === "level") game.scene.start("level", { level: screen.level });
    else game.scene.start(screen.kind === "cutscene" ? "cutscene" : "menu", { screen });
    close = renderScreen(root, screen, app);
  };
}
