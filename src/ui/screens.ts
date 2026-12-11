import { next } from "../flow/flow";
import type { App } from "../types/app";
import type { FlowEvent, Screen } from "../types/flow";
import { openSettings } from "./settings";
import { openShop } from "./shop";

const LEVEL_NAMES = [...Array.from({ length: 15 }, (_, i) => `Level ${i + 1}`), "Castle"];

/** One button: its label and what pressing it means. */
type Choice = [label: string, event: FlowEvent];

function content(screen: Screen, app: App): { title: string; text: string; choices: Choice[] } | null {
  const { progress } = app.save;
  switch (screen.kind) {
    case "title":
      return { title: "Sprite Stack RPG", text: "", choices: [["Play", { type: "play" }], ["Settings", { type: "settings" }]] };
    case "map":
      return {
        title: "Choose a level",
        text: "",
        choices: [
          ...LEVEL_NAMES.map((name, level): Choice => [level < progress.unlocked ? name : `${name}: Locked`, { type: "pick", level }]),
          ["Shop", { type: "shop" }],
          ["Settings", { type: "settings" }],
          ["Back", { type: "back" }],
        ],
      };
    case "results":
    case "dead": {
      const { coins, chests, chestsTotal, timeMs } = screen.result;
      const text = `Coins ${coins} · Chests ${chests}/${chestsTotal} · Time ${Math.round(timeMs / 1000)} s`;
      const first: Choice = screen.kind === "results" ? ["Next", { type: "next" }] : ["Retry", { type: "retry" }];
      const title = screen.kind === "results" ? "Level cleared!" : "You fell";
      return { title, text, choices: [first, ["Shop", { type: "shop" }], ["Map", { type: "back" }]] };
    }
    case "ending":
      return { title: "The end", text: "", choices: [["Title", { type: "done" }]] };
    default:
      return null;
  }
}

/** Shows the HTML part of a screen in root (plain buttons); returns what removes it again. */
// shortcut: plain buttons; the flow stream draws the title, map, results and ending screens.
export function renderScreen(root: HTMLElement, screen: Screen, app: App): () => void {
  const back = (): void => app.go(next(screen, { type: "back" }, app.save));
  if (screen.kind === "shop") return openShop(root, app, back);
  if (screen.kind === "settings") return openSettings(root, app, back);
  const shown = content(screen, app);
  if (!shown) return () => {};

  const panel = root.ownerDocument.createElement("div");
  panel.className = "screen";
  const title = panel.appendChild(root.ownerDocument.createElement("h1"));
  title.textContent = shown.title;
  if (shown.text) panel.appendChild(root.ownerDocument.createElement("p")).textContent = shown.text;
  const menu = panel.appendChild(root.ownerDocument.createElement("div"));
  menu.className = "menu";
  for (const [label, event] of shown.choices) {
    const button = menu.appendChild(root.ownerDocument.createElement("button"));
    button.type = "button";
    button.textContent = label;
    button.disabled = event.type === "pick" && event.level >= app.save.progress.unlocked;
    button.addEventListener("click", () => {
      app.sfx.play("click");
      app.go(next(screen, event, app.save));
    });
  }
  root.appendChild(panel);
  menu.querySelector("button")?.focus();
  return () => panel.remove();
}
