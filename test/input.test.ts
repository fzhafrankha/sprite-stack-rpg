import { describe, expect, it } from "vitest";
import { InputState } from "../src/input/InputState";
import { shouldShowTouch } from "../src/input/visibility";

describe("InputState", () => {
  it("normalizes diagonal movement", () => {
    const i = new InputState();
    i.setKey("KeyW", true); i.setKey("KeyD", true);
    expect(Math.hypot(i.move().x, i.move().y)).toBeCloseTo(1);
  });
  it("reports a press once", () => {
    const i = new InputState();
    i.setKey("KeyJ", true); i.setKey("KeyJ", true);
    expect([i.consume("attack"), i.consume("attack"), i.isHeld("attack")]).toEqual([true, false, true]);
  });
  it("releases by pointer, even when the finger left the button", () => {
    const i = new InputState();
    i.press("attack", 1); i.press("skill", 2); i.release(1);
    expect([i.isHeld("attack"), i.isHeld("skill")]).toEqual([false, true]);
  });
  it("reset clears everything", () => {
    const i = new InputState();
    i.setKey("KeyD", true); i.setStick(1, 0); i.press("dash", 3); i.reset();
    expect(i.move()).toEqual({ x: 0, y: 0 });
    expect(i.isHeld("dash")).toBe(false);
  });
});

describe("shouldShowTouch", () => {
  it.each([
    ["auto", true, null, true],
    ["auto", true, "key", false],
    ["auto", false, null, false],
    ["auto", false, "touch", true],
    ["always", false, "key", true],
    ["never", true, "touch", false],
  ] as const)("visibility %s coarse=%s last=%s", (mode, primaryCoarse, lastInput, want) => {
    expect(shouldShowTouch(mode, { primaryCoarse, lastInput })).toBe(want);
  });
});

describe("InputState item key", () => {
  it("maps 2 to the item action", () => {
    const input = new InputState();
    input.setKey("Digit2", true);
    expect(input.consume("item")).toBe(true);
  });
});
