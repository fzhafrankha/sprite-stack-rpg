import { IMAGES } from "../stack/models";
import { type Offer, SHOP_TABS, type ShopTab, shopOffers } from "../game/shop";
import type { App } from "../types/app";
import "./panels.css";

const TAB_NAMES: Record<ShopTab, string> = { items: "Items", swords: "Swords", armor: "Armor", heroes: "Heroes" };

/** A square picture of one frame of the icons image; the text beside it says the same, so it is hidden from readers. */
export function iconElement(doc: Document, frame: number): HTMLElement {
  const { key, frameW, w } = IMAGES.icons;
  const frames = w / frameW;
  const icon = doc.createElement("span");
  icon.className = "icon";
  icon.setAttribute("aria-hidden", "true");
  icon.style.backgroundImage = `url(art/${key}.png)`;
  icon.style.backgroundSize = `${frames * 100}% 100%`;
  icon.style.backgroundPosition = `${(frame / (frames - 1)) * 100}% 0`;
  return icon;
}

/** "Buy Potion"; an upgrade is already named "Upgrade ...", so its verb is not said twice. */
export function actionPhrase({ verb, name }: Pick<Offer, "verb" | "name">): string {
  return name.startsWith(`${verb} `) ? name : `${verb} ${name}`;
}

/** The shop panel in root. Returns what removes it. */
export function openShop(root: HTMLElement, app: App, close: () => void): () => void {
  const doc = root.ownerDocument;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, className = ""): HTMLElementTagNameMap[K] => {
    const made = parent.appendChild(doc.createElement(tag));
    made.className = className;
    return made;
  };
  const before = doc.activeElement;
  const panel = el("div", root, "screen panel-screen shop");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "shop-title");
  const title = el("h1", panel);
  title.id = "shop-title";
  title.textContent = "Shop";
  const coins = el("p", panel, "coins");
  coins.setAttribute("aria-live", "polite");
  const tabs = el("div", panel, "tabs");
  tabs.setAttribute("role", "tablist");
  const list = el("div", panel, "offers");
  list.setAttribute("role", "tabpanel");
  const note = el("p", panel, "note");
  note.setAttribute("role", "status");
  const back = el("button", panel, "back");
  back.type = "button";
  back.textContent = "Back";
  back.addEventListener("click", close);

  let tab: ShopTab = "items";
  const tabButtons = SHOP_TABS.map((id, index) => {
    const button = el("button", tabs, "tab");
    button.type = "button";
    button.setAttribute("role", "tab");
    button.textContent = TAB_NAMES[id];
    button.addEventListener("click", () => {
      tab = id;
      note.textContent = "";
      render();
    });
    // Arrow keys move along the tabs, as in any tab bar.
    button.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (step === 0) return;
      event.preventDefault();
      const target = tabButtons[(index + step + SHOP_TABS.length) % SHOP_TABS.length]!;
      target.click();
      target.focus();
    });
    return button;
  });

  const press = (offer: Offer, index: number): void => {
    const result = offer.run(app.save);
    if (result.ok) {
      app.save = result.save;
      app.persist();
      app.sfx.play("buy");
      note.textContent = `${actionPhrase(offer)}: done.`;
    } else {
      app.sfx.play("deny");
      note.textContent = `${offer.name}: ${offer.blocked ?? "cannot do that now"}.`;
    }
    render(offer.id, index);
  };

  /** Draws the active tab again; focus stays on the same offer, or the same place in the list. */
  function render(focusId?: string, focusIndex = 0): void {
    coins.textContent = `Coins: ${app.save.coins}`;
    tabButtons.forEach((button, i) => button.setAttribute("aria-selected", String(SHOP_TABS[i] === tab)));
    list.replaceChildren();
    const offers = shopOffers(app.save, tab);
    const buttons = offers.map((offer, index) => {
      const row = el("div", list, "offer");
      row.appendChild(iconElement(doc, offer.icon));
      const text = el("div", row, "text");
      el("strong", text).textContent = offer.name;
      el("span", text).textContent = offer.detail;
      const why = el("span", text, "why");
      why.id = `why-${offer.id}`;
      why.textContent = offer.blocked ?? "";
      const button = el("button", row, "buy");
      button.type = "button";
      button.textContent = offer.price > 0 ? `${offer.verb}: ${offer.price} coins` : offer.verb;
      button.setAttribute("aria-label", offer.price > 0 ? `${actionPhrase(offer)} for ${offer.price} coins` : actionPhrase(offer));
      // Not `disabled`: a refused button stays reachable by keyboard, and pressing it says why.
      if (offer.blocked) {
        button.setAttribute("aria-disabled", "true");
        button.setAttribute("aria-describedby", why.id);
      }
      button.addEventListener("click", () => press(offer, index));
      return button;
    });
    if (focusId !== undefined) {
      const at = offers.findIndex((o) => o.id === focusId);
      buttons[at >= 0 ? at : Math.min(focusIndex, buttons.length - 1)]?.focus();
    }
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") close();
  };
  panel.addEventListener("keydown", onKey);
  render();
  tabButtons[0]!.focus();
  return () => {
    panel.remove();
    if (before instanceof HTMLElement && before.isConnected) before.focus();
  };
}
