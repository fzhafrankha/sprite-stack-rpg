import type { Vec } from "../types/shared";

export type Action = "attack" | "skill" | "dash" | "potion" | "item" | "pause";

const ACTION_KEYS: Record<Action, readonly string[]> = {
  attack: ["KeyJ", "Space"],
  skill: ["KeyK"],
  dash: ["KeyL", "ShiftLeft", "ShiftRight"],
  potion: ["Digit1"],
  item: ["Digit2"],
  pause: ["Escape"],
};

const MOVE_KEYS = {
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
} as const;

function actionFor(code: string): Action | undefined {
  return (Object.keys(ACTION_KEYS) as Action[]).find((a) => ACTION_KEYS[a].includes(code));
}

export function isGameKey(code: string): boolean {
  return actionFor(code) !== undefined || Object.values(MOVE_KEYS).flat().some((c) => c === code);
}

export class InputState {
  private readonly keys = new Set<string>();
  private readonly pointers = new Map<number, Action>();
  private readonly pressed = new Set<Action>();
  private stick: Vec = { x: 0, y: 0 };

  setKey(code: string, down: boolean): void {
    if (!down) {
      this.keys.delete(code);
      return;
    }
    const action = actionFor(code);
    if (action) this.markPress(action);
    this.keys.add(code);
  }

  setStick(x: number, y: number): void {
    this.stick = { x, y };
  }

  press(a: Action, pointerId: number): void {
    this.markPress(a);
    this.pointers.set(pointerId, a);
  }

  release(pointerId: number): void {
    this.pointers.delete(pointerId);
  }

  reset(): void {
    this.keys.clear();
    this.pointers.clear();
    this.pressed.clear();
    this.setStick(0, 0);
  }

  move(): Vec {
    const x = this.axis(MOVE_KEYS.left, MOVE_KEYS.right) + this.stick.x;
    const y = this.axis(MOVE_KEYS.up, MOVE_KEYS.down) + this.stick.y;
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length };
  }

  isHeld(a: Action): boolean {
    return ACTION_KEYS[a].some((code) => this.keys.has(code)) || [...this.pointers.values()].includes(a);
  }

  /** True once per press, even if the button was already let go again. */
  consume(a: Action): boolean {
    return this.pressed.delete(a);
  }

  // Must run before the new key or pointer is stored.
  private markPress(a: Action): void {
    if (!this.isHeld(a)) this.pressed.add(a);
  }

  private axis(negative: readonly string[], positive: readonly string[]): number {
    const held = (codes: readonly string[]): number => Number(codes.some((c) => this.keys.has(c)));
    return held(positive) - held(negative);
  }
}
