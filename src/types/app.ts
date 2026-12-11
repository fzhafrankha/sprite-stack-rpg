import type { Music } from "../audio/music";
import type { Sfx } from "../audio/sfx";
import type { InputState } from "../input/InputState";
import type { Hud } from "../ui/hud";
import type { Screen } from "./flow";
import type { SaveData } from "./shared";

/** Everything that outlives one screen. */
export interface App {
  controls: InputState;
  save: SaveData;
  persist(): void;
  sfx: Sfx;
  music: Music;
  hud: Hud;
  /** Leaves the current screen for another. */
  go(screen: Screen): void;
}
