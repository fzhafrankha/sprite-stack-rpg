import { buyPotion } from "../game/shop";
import type { App } from "../types/app";

/** The shop panel in root. Returns what removes it. */
// shortcut: only a potion button over the stub rules; the shop stream builds the tabs.
export function openShop(root: HTMLElement, app: App, close: () => void): () => void {
  const doc = root.ownerDocument;
  const panel = doc.createElement("div");
  panel.className = "screen";
  panel.appendChild(doc.createElement("h1")).textContent = "Shop";
  const coins = panel.appendChild(doc.createElement("p"));
  coins.setAttribute("aria-live", "polite");
  const show = (note = ""): void => {
    coins.textContent = `Coins ${app.save.coins}${note}`;
  };
  show();
  const menu = panel.appendChild(doc.createElement("div"));
  menu.className = "menu";
  const potion = menu.appendChild(doc.createElement("button"));
  potion.type = "button";
  potion.textContent = "Potion";
  potion.addEventListener("click", () => {
    const result = buyPotion(app.save);
    if (result.ok) {
      app.save = result.save;
      app.persist();
      app.sfx.play("buy");
      show();
    } else {
      app.sfx.play("deny");
      show(` · Cannot buy: ${result.reason}`);
    }
  });
  const back = menu.appendChild(doc.createElement("button"));
  back.type = "button";
  back.textContent = "Back";
  back.addEventListener("click", close);
  root.appendChild(panel);
  potion.focus();
  return () => panel.remove();
}
