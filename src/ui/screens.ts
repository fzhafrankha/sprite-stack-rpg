import { LEVELS } from "../data/levels";
import { isNewGame, next } from "../flow/flow";
import type { App } from "../types/app";
import type { FlowEvent, Screen } from "../types/flow";
import { button, el } from "./dom";
import { levelName, renderMap } from "./mapScreen";
import { openSettings } from "./settings";
import { openShop } from "./shop";

const TITLE = "Sprite Stack RPG";
const BLURB =
  "Monsters killed his two daughters and carried off his wife. The knight has sworn to save her and to cut down all who stand in his way.";
const CREDITS = [
  "Built with Phaser and pixelfx, both under the MIT License.",
  "Pictures are stacks of flat slices, drawn as pixel art for this game.",
  "Music and sound effects are synthesised in your browser.",
  "Thank you for playing.",
];

const seconds = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** A centred panel with a heading, optional lines of text and a column of buttons. */
function panelOf(root: HTMLElement, title: string, lines: readonly string[]): { panel: HTMLElement; menu: HTMLElement } {
  const panel = el(root, "div", "screen");
  el(panel, "h1", "", title);
  for (const line of lines) el(panel, "p", "", line);
  return { panel, menu: el(panel, "div", "menu") };
}

function title(root: HTMLElement, app: App, send: (e: FlowEvent) => void): () => void {
  const main = panelOf(root, TITLE, [BLURB]);
  const play = button(main.menu, app, isNewGame(app.save) ? "Play" : "Continue", () => send({ type: "play" }));
  button(main.menu, app, "Settings", () => send({ type: "settings" }));
  const credits = panelOf(root, "Credits", CREDITS);
  credits.panel.hidden = true;
  const showCredits = (on: boolean): void => {
    main.panel.hidden = on;
    credits.panel.hidden = !on;
    (on ? credits.menu.querySelector("button") : play)?.focus();
  };
  button(main.menu, app, "Credits", () => showCredits(true));
  button(credits.menu, app, "Back", () => showCredits(false));
  play.focus();
  return () => {
    main.panel.remove();
    credits.panel.remove();
  };
}

/** The closing screen: the story's last words and the credits. */
function ending(root: HTMLElement, app: App, send: (e: FlowEvent) => void): () => void {
  const { panel, menu } = panelOf(root, "The End", ["The monsters are beaten. The knight and his wife are together again, and they will remember their daughters.", ...CREDITS]);
  button(menu, app, "Title", () => send({ type: "done" })).focus();
  return () => panel.remove();
}

function summary(root: HTMLElement, app: App, screen: Screen & { kind: "results" | "dead" }, send: (e: FlowEvent) => void): () => void {
  const { coins, chests, chestsTotal, timeMs } = screen.result;
  const won = screen.kind === "results";
  const lines = [`Coins +${coins}`, `Chests ${chests}/${chestsTotal}`, `Time ${seconds(timeMs)}`];
  const { panel, menu } = panelOf(root, won ? `${levelName(screen.level)} cleared!` : "You fell", lines);
  const hasNext = won && screen.level + 1 < LEVELS.length && screen.level + 1 < app.save.progress.unlocked;
  const first = won ? (hasNext ? button(menu, app, "Next", () => send({ type: "next" })) : null) : button(menu, app, "Retry", () => send({ type: "retry" }));
  const shop = button(menu, app, "Shop", () => send({ type: "shop" }));
  button(menu, app, "Map", () => send({ type: "back" }));
  (first ?? shop).focus();
  return () => panel.remove();
}

/** Shows the HTML part of a screen in root; returns what removes it again. */
export function renderScreen(root: HTMLElement, screen: Screen, app: App): () => void {
  const send = (e: FlowEvent): void => app.go(next(screen, e, app.save));
  switch (screen.kind) {
    case "shop":
      return openShop(root, app, () => send({ type: "back" }));
    case "settings":
      return openSettings(root, app, () => send({ type: "back" }));
    case "title":
      return title(root, app, send);
    case "map":
      return renderMap(root, app, screen);
    case "results":
    case "dead":
      return summary(root, app, screen, send);
    case "ending":
      return ending(root, app, send);
    // A level has its own HUD, and a cutscene builds its own caption and Skip button.
    default:
      return () => {};
  }
}
