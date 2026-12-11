import Phaser from "phaser";
import { next } from "../flow/flow";
import type { App } from "../types/app";
import type { Screen } from "../types/flow";

/** Plays one cutscene, then moves on to the screen after it. */
// shortcut: plays nothing and moves on at once; the story stream adds the scenes.
export class CutsceneScene extends Phaser.Scene {
  private screen: Screen = { kind: "title" };

  constructor(private readonly app: App) {
    super("cutscene");
  }

  init(data: { screen: Screen }): void {
    this.screen = data.screen;
  }

  create(): void {
    this.app.go(next(this.screen, { type: "done" }, this.app.save));
  }
}
