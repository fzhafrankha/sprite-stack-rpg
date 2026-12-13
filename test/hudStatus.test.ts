import { describe, expect, it } from "vitest";
import type { StatusView } from "../src/types/status";
import { InputState } from "../src/input/InputState";
import { Hud, statusChange, type StatusShown } from "../src/ui/hud";

const view = (id: StatusView["id"], level: number): StatusView => ({ id, label: id, level });

describe("HUD status diff", () => {
  it("asks for chips when the list changes, bars when only a level moves a step, else nothing", () => {
    const shown: StatusShown = { ids: [], steps: [] };
    expect(statusChange(shown, [])).toBe("none");
    expect(statusChange(shown, [view("cold", 0.5)])).toBe("list");
    expect(statusChange(shown, [view("cold", 0.5)])).toBe("none");
    expect(statusChange(shown, [view("cold", 0.501)])).toBe("none");
    expect(statusChange(shown, [view("cold", 0.6)])).toBe("levels");
    expect(statusChange(shown, [view("cold", 0.6), view("slow", 1)])).toBe("list");
    expect(statusChange(shown, [view("slow", 1), view("cold", 0.6)])).toBe("list");
    expect(statusChange(shown, [])).toBe("list");
  });
});

/** Just enough of an element for the chips; a selector always finds the same child. */
class Node {
  children: Node[] = [];
  private readonly found = new Map<string, Node>();
  readonly attrs: Record<string, string> = {};
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly ownerDocument = { createElement: (): Node => new Node() };
  textContent = "";
  innerHTML = "";
  addEventListener(): void {}
  appendChild(child: Node): Node {
    this.children.push(child);
    return child;
  }
  replaceChildren(): void {
    this.children = [];
  }
  setAttribute(name: string, value: string): void {
    this.attrs[name] = value;
  }
  querySelector(selector: string): Node {
    const node = this.found.get(selector) ?? new Node();
    this.found.set(selector, node);
    return node;
  }
}

describe("HUD status chips", () => {
  const root = new Node();
  const hud = new Hud(root as unknown as HTMLElement, new InputState());
  const list = root.querySelector(".status");
  const meter = (i: number): Node => list.children[i]!.querySelector('[role="meter"]');

  it("builds a named chip with a bar, then only moves the bar, and clears", () => {
    hud.status([view("cold", 0.5)]);
    const chip = list.children[0]!;
    expect(chip.dataset.status).toBe("cold");
    expect(chip.querySelector("span").textContent).toBe("cold");
    expect(meter(0).attrs).toMatchObject({ "aria-label": "cold", "aria-valuenow": "50" });
    expect(meter(0).querySelector(".fill").style.width).toBe("50%");

    hud.status([view("cold", 0.75)]);
    expect(list.children[0]).toBe(chip);
    expect(meter(0).attrs["aria-valuenow"]).toBe("75");

    hud.status([view("cold", 0.75), view("slow", 1)]);
    expect(list.children.map((c) => c.dataset.status)).toEqual(["cold", "slow"]);
    expect(meter(1).attrs["aria-valuenow"]).toBe("100");

    hud.status([]);
    expect(list.children).toEqual([]);
  });
});

describe("HUD item and buffs", () => {
  const root = new Node();
  const button = new Node() as Node & { hidden?: boolean };
  Object.assign(root.ownerDocument, { querySelector: (s: string): Node | null => (s.includes('"item"') ? button : null) });
  const hud = new Hud(root as unknown as HTMLElement, new InputState());
  const base = { hp: 100, chunk: 100, maxHp: 100, potions: 1, coins: 0, skillReadyIn: 0, shieldMs: 0, tonicMs: 0, warmMs: 0 };

  it("names the slot item with its count on the readout and the touch button, and hides both without one", () => {
    hud.set({ ...base, item: { name: "Bomb", count: 2 } });
    expect(root.querySelector('[data-stat="item"]').textContent).toBe("Bomb 2");
    expect([button.textContent, button.hidden]).toEqual(["Bomb 2", false]);
    hud.set({ ...base, item: null });
    expect(root.querySelector('[data-stat="item"]').textContent).toBe("");
    expect(button.hidden).toBe(true);
  });

  it("says in words what is still working", () => {
    hud.set({ ...base, item: null, shieldMs: 900, tonicMs: 8200 });
    expect(root.querySelector('[data-stat="buffs"]').textContent).toBe("Shield 1s · Strength 9s");
  });
});
