import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindControls } from "../src/input/bindings";
import { InputState } from "../src/input/InputState";

// Just enough DOM for bindControls to run in Node.
class FakeElement extends EventTarget {
  hidden = false;
  readonly dataset: Record<string, string> = {};
  readonly style = { transform: "" };
  readonly classList = { add: (): void => {}, remove: (): void => {} };
  constructor(private readonly tag: string) {
    super();
  }
  closest(selector: string): this | null {
    return selector.split(", ").includes(this.tag) ? this : null;
  }
  querySelector(): null {
    return null;
  }
  setPointerCapture(): void {}
  getBoundingClientRect(): { left: number; top: number; width: number } {
    return { left: 0, top: 0, width: 100 };
  }
}

const stick = new FakeElement("div");
const attack = new FakeElement("button");
attack.dataset.action = "attack";
const root = Object.assign(new FakeElement("div"), {
  querySelector: () => stick,
  querySelectorAll: (selector: string) =>
    selector === "[data-touch]" ? [stick, attack] : selector === "[data-action]" ? [attack] : [attack, stick],
});

function fire(target: EventTarget, type: string, props: object = {}, from?: EventTarget): Event {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, props);
  if (from) Object.defineProperty(event, "target", { value: from });
  target.dispatchEvent(event);
  return event;
}

let win: EventTarget;
let input: InputState;
let unbind: () => void;

beforeEach(() => {
  win = Object.assign(new EventTarget(), {
    matchMedia: () => Object.assign(new EventTarget(), { matches: true }),
  });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Element", FakeElement);
  input = new InputState();
  unbind = bindControls(root as unknown as HTMLElement, input, () => "auto");
});

afterEach(() => {
  unbind();
  vi.unstubAllGlobals();
});

const key = (code: string, extra: object = {}, from?: EventTarget): Event =>
  fire(win, "keydown", { code, key: code, repeat: false, metaKey: false, ctrlKey: false, ...extra }, from);

describe("keyboard", () => {
  it("a repeating or unrelated key leaves the touch controls and held fingers alone", () => {
    fire(attack, "pointerdown", { pointerId: 7 });
    key("KeyD", { repeat: true });
    key("KeyP");
    expect([attack.hidden, input.isHeld("attack")]).toEqual([false, true]);
    key("KeyD");
    expect([attack.hidden, input.isHeld("attack")]).toEqual([true, false]);
  });

  it("still stops a repeating arrow from scrolling the page", () => {
    expect(key("ArrowDown", { repeat: true }).defaultPrevented).toBe(true);
  });

  it.each(["input", "select", "textarea"])("ignores keys typed into a %s", (tag) => {
    expect(key("Space", {}, new FakeElement(tag)).defaultPrevented).toBe(false);
    expect([input.consume("attack"), input.isHeld("attack")]).toEqual([false, false]);
  });
});

describe("stick", () => {
  it("hands over to a new finger when an old one was never lifted", () => {
    fire(stick, "pointerdown", { pointerId: 1, clientX: 100, clientY: 50 });
    fire(stick, "pointerdown", { pointerId: 2, clientX: 0, clientY: 50 });
    expect(input.move().x).toBe(-1);
    fire(win, "pointerup", { pointerId: 2, pointerType: "touch" });
    expect(input.move()).toEqual({ x: 0, y: 0 });
  });
});

describe("context menu", () => {
  it("is blocked anywhere on the page", () => {
    expect(fire(win, "contextmenu").defaultPrevented).toBe(true);
  });
});
