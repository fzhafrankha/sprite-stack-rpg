import { IMAGES } from "../stack/models";
import { type Offer, SHOP_TABS, type ShopTab, shopOffers } from "../game/shop";
import type { App } from "../types/app";
import "./panels.css";

const TAB_NAMES: Record<ShopTab, string> = { items: "Items", swords: "Swords", armor: "Armor", accessories: "Accessories", heroes: "Heroes" };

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

/** "Buy 1 Potion", "Upgrade Iron Sword": what a screen reader says for a button. */
export function actionPhrase({ verb, name }: Pick<Offer, "verb" | "name">): string {
  return `${verb} ${name}`;
}

/** A good that can be put to use, but is not in use, is one the player already owns. */
const isOwned = (offers: readonly Offer[]): boolean => offers.some((o) => /^(equip|wear|pick)-/.test(o.id) && o.blocked === null);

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
  // Back, title and coins share one row that never scrolls away.
  const bar = el("div", panel, "bar");
  const back = el("button", bar, "back");
  back.type = "button";
  back.textContent = "Back";
  back.addEventListener("click", close);
  const title = el("h1", bar);
  title.id = "shop-title";
  title.textContent = "Shop";
  const coins = el("p", bar, "coins");
  coins.setAttribute("aria-live", "polite");
  const tabs = el("div", panel, "tabs");
  tabs.setAttribute("role", "tablist");
  const list = el("div", panel, "offers");
  list.setAttribute("role", "tabpanel");
  const note = el("p", panel, "note");
  note.setAttribute("role", "status");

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
      list.scrollTop = 0;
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
    render(offer, index);
  };

  /** Draws the active tab again; focus stays on the pressed button, else its good, else its place in the list. */
  function render(pressed?: Offer, pressedIndex = 0): void {
    coins.textContent = `Coins: ${app.save.coins}`;
    tabButtons.forEach((button, i) => button.setAttribute("aria-selected", String(SHOP_TABS[i] === tab)));
    list.replaceChildren();
    const offers = shopOffers(app.save, tab);
    const goods = [...new Set(offers.map((o) => o.good))];
    const buttons: HTMLButtonElement[] = [];
    for (const good of goods) {
      const own = offers.filter((o) => o.good === good);
      const card = el("div", list, "offer");
      card.appendChild(iconElement(doc, own[0]!.icon));
      const text = el("div", card, "text");
      el("strong", text).textContent = own[0]!.name;
      if (isOwned(own)) el("span", text, "owned").textContent = "Owned";
      el("span", text).textContent = own[0]!.detail;
      const actions = el("div", card, "actions");
      for (const offer of own) {
        const index = buttons.length;
        const action = el("div", actions, "action");
        const button = el("button", action, "buy");
        button.type = "button";
        button.textContent = offer.price > 0 ? `${offer.verb}: ${offer.price} coins` : offer.verb;
        button.setAttribute("aria-label", offer.price > 0 ? `${actionPhrase(offer)} for ${offer.price} coins` : actionPhrase(offer));
        // Not `disabled`: a refused button stays reachable by keyboard, and pressing it says why.
        if (offer.blocked) {
          button.setAttribute("aria-disabled", "true");
          // A state ("Equipped") is already the button's own text.
          if (offer.blocked !== offer.verb) {
            const why = el("span", action, "why");
            why.id = `why-${offer.id}`;
            why.textContent = offer.blocked;
            button.setAttribute("aria-describedby", why.id);
          }
        }
        button.addEventListener("click", () => press(offer, index));
        buttons.push(button);
      }
    }
    if (pressed) {
      let at = offers.findIndex((o) => o.id === pressed.id);
      if (at < 0) at = offers.findIndex((o) => o.good === pressed.good);
      buttons[at >= 0 ? at : Math.min(pressedIndex, buttons.length - 1)]?.focus();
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
