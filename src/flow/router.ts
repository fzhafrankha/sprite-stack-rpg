import type Phaser from "phaser";
import type { App } from "../types/app";
import type { Screen } from "../types/flow";
import { renderScreen } from "../ui/screens";
import { trackFor } from "./flow";
import { installKeyGuard } from "./keyGuard";

/** Scenes that show a screen; exactly one runs at a time. */
const SCENES = ["level", "menu", "cutscene"] as const;

/** Returns the function behind app.go: it swaps the Phaser scene and the HTML screen, and picks the music. */
export function createRouter(game: Phaser.Game, app: App): (s: Screen) => void {
  const root = document.getElementById("screen");
  if (!root) throw new Error("Missing #screen element");
  const guard = installKeyGuard(root);
  let close = (): void => {};
  return (screen) => {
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
}
