import Phaser from "phaser";
import { Music } from "./audio/music";
import { Sfx } from "./audio/sfx";
import { LEVELS } from "./data/levels";
import { parseLevel } from "./game/levelMap";
import { battleSelfTests } from "./game/selfTest";
import { isTestMode, testStorage } from "./game/testMode";
import { bindControls } from "./input/bindings";
import { InputState } from "./input/InputState";
import { createRouter } from "./flow/router";
import { browserStorage, loadSave, writeSave } from "./save/save";
import { applySettings } from "./save/settings";
import { BootScene } from "./scenes/BootScene";
import { CutsceneScene } from "./scenes/CutsceneScene";
import { GalleryScene } from "./scenes/GalleryScene";
import { LevelScene } from "./scenes/LevelScene";
import { MenuScene } from "./scenes/MenuScene";
import { MODELS } from "./stack/models";
import type { App } from "./types/app";
import type { Screen } from "./types/flow";
import { Hud } from "./ui/hud";
import { installTestPanel } from "./ui/testPanel";

declare global {
  interface Window {
    __omGame?: {
      getState(): object | null;
      runSelfTests(): Record<string, { pass: boolean }>;
      /** Development builds only. */
      dev?: { go(s: Screen): void; win(): void; teleport(x: number, y: number): void };
    };
  }
}

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} element`);
  return found;
}

const testing = isTestMode(window.location.search);
// Test mode has its own save, so it never touches real progress.
const storage = testing ? testStorage(browserStorage()) : browserStorage();
const save = loadSave(storage);
const controls = new InputState();
const sfx = new Sfx();
const music = new Music();
sfx.muted = save.settings.muted;
music.muted = !save.settings.music;
applySettings(save.settings, document);
// Every gesture: touch pointerdown is cancelled by the controls, and a resume can be refused.
for (const type of ["pointerup", "touchend", "keydown"]) {
  window.addEventListener(type, () => sfx.unlock(), { capture: true, passive: true });
}

const app: App = {
  controls,
  save,
  sfx,
  music,
  hud: new Hud(element("hud"), controls),
  // app.save, not save: the shop may hand back a new save object.
  persist: () => writeSave(storage, app.save),
  go: (screen) => router.go(screen),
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
  scene: [new BootScene(app), level, new MenuScene(app), new CutsceneScene(app), GalleryScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});

window.__omGame = {
  getState: () => level.getState(),
  runSelfTests: () => ({
    texturesBaked: { pass: Object.values(MODELS).every((m) => game.textures.exists(`${m.key}-stack`)) },
    ...battleSelfTests(parseLevel(LEVELS[0]!), app.save),
  }),
};
const router = createRouter(game, app);
if (import.meta.env.DEV) {
  window.__omGame.dev = { go: app.go, win: () => level.devWin(), teleport: (x, y) => level.devTeleport(x, y) };
}

if (testing) {
  // Not before the first screen is up: the panel's actions need the art loaded.
  installTestPanel(app, level, router, () => ["level", "menu", "cutscene"].some((key) => game.scene.isActive(key)));
}

// Shown by the router once a level starts.
app.hud.visible(false);
app.hud.onSettings = router.settings;

bindControls(element("controls"), controls, () => app.save.settings.controls);
