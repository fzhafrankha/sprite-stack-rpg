import Phaser from "phaser";
import { Music } from "./audio/music";
import { Sfx } from "./audio/sfx";
import { LEVELS } from "./data/levels";
import { parseLevel } from "./game/levelMap";
import { battleSelfTests } from "./game/selfTest";
import { bindControls } from "./input/bindings";
import { InputState } from "./input/InputState";
import { browserStorage, loadSave, writeSave } from "./save/save";
import { BootScene } from "./scenes/BootScene";
import { GalleryScene } from "./scenes/GalleryScene";
import { LevelScene } from "./scenes/LevelScene";
import { MODELS } from "./stack/models";
import type { App } from "./types/app";
import { Hud } from "./ui/hud";

declare global {
  interface Window {
    __omGame?: { getState(): object | null; runSelfTests(): Record<string, { pass: boolean }> };
  }
}

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} element`);
  return found;
}

const storage = browserStorage();
const save = loadSave(storage);
const controls = new InputState();
const sfx = new Sfx();
sfx.muted = save.settings.muted;
// Every gesture: touch pointerdown is cancelled by the controls, and a resume can be refused.
for (const type of ["pointerup", "touchend", "keydown"]) {
  window.addEventListener(type, () => sfx.unlock(), { capture: true, passive: true });
}

const app: App = {
  controls,
  save,
  sfx,
  music: new Music(),
  hud: new Hud(element("hud"), controls),
  persist: () => writeSave(storage, save),
  // shortcut: until the router exists every screen restarts the first level.
  go: () => game.scene.start("level", { level: 0 }),
};
const level = new LevelScene(app);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: 480,
  height: 270,
  pixelArt: true,
  // Plain <img> loading: some headless browsers cannot decode the default blob: URLs.
  // CORS mode: a sandboxed iframe has an opaque origin, and WebGL rejects images fetched without it.
  loader: { imageLoadType: "HTMLImageElement", crossOrigin: "anonymous" },
  backgroundColor: "#1a1c2c",
  physics: { default: "arcade" },
  // Sounds are synthesised in src/audio, so Phaser's own manager would only open a second AudioContext.
  audio: { noAudio: true },
  scene: [BootScene, level, GalleryScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});

window.__omGame = {
  getState: () => level.getState(),
  runSelfTests: () => ({
    texturesBaked: { pass: Object.values(MODELS).every((m) => game.textures.exists(`${m.key}-stack`)) },
    ...battleSelfTests(parseLevel(LEVELS[0]!), save),
  }),
};

bindControls(element("controls"), controls, () => save.settings.controls);
