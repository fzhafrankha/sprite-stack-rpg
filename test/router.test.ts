import type Phaser from "phaser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRouter, type Router } from "../src/flow/router";
import type { App } from "../src/types/app";
import type { Screen } from "../src/types/flow";

const dom = vi.hoisted(() => ({ screens: [] as string[], panels: 0, panelClose: (): void => {} }));

vi.mock("../src/ui/screens", () => ({
  renderScreen: (_root: unknown, screen: { kind: string }) => {
    dom.screens.push(screen.kind);
    return () => dom.screens.splice(dom.screens.indexOf(screen.kind), 1);
  },
}));
vi.mock("../src/ui/settings", () => ({
  openSettings: (_root: unknown, _app: unknown, close: () => void) => {
    dom.panels++;
    dom.panelClose = close;
    return () => dom.panels--;
  },
}));

interface Key {
  key: string;
  code: string;
  repeat: boolean;
  stopImmediatePropagation(): void;
}

/** Window listeners in the order a browser runs them for a key on an element: capture first. */
function fakeWindow(): { window: object; press(key: string): void } {
  const listeners: { type: string; run: (e: Key) => void; capture: boolean }[] = [];
  const window = {
    addEventListener: (type: string, run: (e: Key) => void, options?: { capture?: boolean }) => {
      listeners.push({ type, run, capture: options?.capture ?? false });
    },
    removeEventListener: (type: string, run: (e: Key) => void) => {
      const at = listeners.findIndex((l) => l.type === type && l.run === run);
      if (at >= 0) listeners.splice(at, 1);
    },
  };
  const press = (key: string): void => {
    let stopped = false;
    const event: Key = { key, code: key, repeat: false, stopImmediatePropagation: () => (stopped = true) };
    const keydown = listeners.filter((l) => l.type === "keydown");
    for (const l of [...keydown.filter((k) => k.capture), ...keydown.filter((k) => !k.capture)]) {
      if (stopped) return;
      l.run(event);
    }
  };
  return { window, press };
}

let log: string[];
let onStart: (key: string) => void;
let hud: { inert: boolean; addEventListener(): void };
let press: (key: string) => void;
let router: Router;
let resets: number;
let running: string;

beforeEach(() => {
  log = [];
  resets = 0;
  running = "level";
  onStart = () => {};
  dom.screens.length = 0;
  dom.panels = 0;
  hud = { inert: false, addEventListener: () => {} };
  const fake = fakeWindow();
  press = fake.press;
  vi.stubGlobal("window", fake.window);
  vi.stubGlobal("document", { getElementById: (id: string) => (id === "hud" ? hud : { addEventListener: () => {} }) });
  const scene = {
    stop: (key: string) => log.push(`stop ${key}`),
    start: (key: string) => {
      log.push(`start ${key}`);
      onStart(key);
      log.push(`started ${key}`);
    },
    pause: (key: string) => log.push(`pause ${key}`),
    resume: (key: string) => log.push(`resume ${key}`),
    isActive: (key: string) => key === running,
  };
  const app = {
    controls: { reset: () => resets++ },
    hud: { visible: () => {} },
    music: { play: () => {} },
    save: { progress: { finished: false } },
    persist: () => {},
  };
  router = createRouter({ scene } as unknown as Phaser.Game, app as unknown as App);
});

afterEach(() => vi.unstubAllGlobals());

const cutscene: Screen = { kind: "cutscene", id: "kidnap1", then: { kind: "map" } };

describe("go from inside a scene's create()", () => {
  it("runs after the outer screen is up, and leaves only the inner screen", () => {
    onStart = (key) => {
      if (key === "cutscene") router.go({ kind: "map" });
    };
    router.go(cutscene);
    expect(log.indexOf("start menu")).toBeGreaterThan(log.indexOf("started cutscene"));
    expect(dom.screens).toEqual(["map"]);
  });

  it("still routes after a screen threw", () => {
    onStart = () => {
      throw new Error("boom");
    };
    expect(() => router.go(cutscene)).toThrow("boom");
    onStart = () => {};
    router.go({ kind: "title" });
    expect(dom.screens).toEqual(["title"]);
  });
});

describe("settings over the pause menu", () => {
  it("freezes the level and the pause menu, once", () => {
    router.settings();
    router.settings();
    expect(dom.panels).toBe(1);
    expect(log).toEqual(["pause level"]);
    expect(hud.inert).toBe(true);
  });

  it("lets no key reach the game, and Escape closes the panel", () => {
    const game: string[] = [];
    window.addEventListener("keydown", (e) => game.push(e.code));
    router.settings();
    press("KeyP");
    press("Space");
    expect(dom.panels).toBe(1);
    press("Escape");
    expect(game).toEqual([]);
    expect(dom.panels).toBe(0);
    expect(hud.inert).toBe(false);
    expect(log).toEqual(["pause level", "resume level"]);
    expect(resets).toBe(1);
    press("KeyP");
    expect(game).toEqual(["KeyP"]);
  });

  it("closes from its Back button, and can open again", () => {
    router.settings();
    dom.panelClose();
    dom.panelClose();
    expect(log).toEqual(["pause level", "resume level"]);
    router.settings();
    expect(dom.panels).toBe(1);
  });

  it("closes on a screen change", () => {
    router.settings();
    router.go({ kind: "map" });
    expect(dom.panels).toBe(0);
    expect(hud.inert).toBe(false);
    expect(log.indexOf("resume level")).toBeLessThan(log.indexOf("stop level"));
  });
});

describe("an overlay over any screen", () => {
  it("freezes and then resumes the scene that is running", () => {
    running = "cutscene";
    let removed = 0;
    const close = router.overlay(() => () => removed++);
    close?.();
    expect([removed, log]).toEqual([1, ["pause cutscene", "resume cutscene"]]);
  });

  it("draws a menu screen again, but never restarts a level", () => {
    router.go({ kind: "map" });
    log.length = 0;
    router.refresh();
    expect(log).toContain("start menu");
    router.go({ kind: "level", level: 0 });
    log.length = 0;
    router.refresh();
    expect(log).toEqual([]);
  });
});
