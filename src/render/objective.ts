import type Phaser from "phaser";
import type { Vec } from "../types/shared";

/** Arrow at the screen edge towards the objective, or a bouncing marker when it is on screen. */
// shortcut: draws nothing yet; the world stream writes it.
export class ObjectiveMarker {
  constructor(protected readonly scene: Phaser.Scene) {}

  update(_target: Vec | null, _cam: Phaser.Cameras.Scene2D.Camera): void {}
}
