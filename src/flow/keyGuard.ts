/**
 * Stops a key held from one screen from pressing a button on the next. Without it, Space held to
 * attack would press Retry the moment the death screen appears, and a held Enter would repeat-click Next.
 * Only clicks made by the keyboard (detail 0) are held back, and only while a key that was already down
 * when the screen appeared is still down. A click from a script or a pointer is never touched.
 */
export class KeyGuard {
  private readonly down = new Set<string>();
  /** Keys that were down when the current screen appeared. */
  private carried = new Set<string>();
  /** True during the keyup of a carried key: Space clicks right after its keyup. */
  private releasing = false;

  keydown(code: string): void {
    this.down.add(code);
  }

  keyup(code: string): void {
    this.down.delete(code);
    if (this.carried.delete(code)) this.releasing = true;
  }

  /** Call after the keyup event has been dispatched, so the click that follows it is still held back. */
  settle(): void {
    this.releasing = false;
  }

  /** Forgets every key, e.g. when the window loses focus and the keyups never come. */
  clear(): void {
    this.down.clear();
    this.carried.clear();
  }

  /** A new screen appeared. */
  arm(): void {
    this.carried = new Set(this.down);
  }

  /** Whether a click with this `detail` must be ignored. */
  blocks(detail: number): boolean {
    return detail === 0 && (this.carried.size > 0 || this.releasing);
  }
}

/** Wires one guard to the page: key tracking on the window, and a click filter on each root. Returns the guard. */
export function installKeyGuard(...roots: HTMLElement[]): KeyGuard {
  const guard = new KeyGuard();
  window.addEventListener("keydown", (e) => guard.keydown(e.code), { capture: true });
  window.addEventListener(
    "keyup",
    (e) => {
      guard.keyup(e.code);
      // The click of a released Space is dispatched right after this event, before the next task.
      setTimeout(() => guard.settle(), 0);
    },
    { capture: true },
  );
  window.addEventListener("blur", () => guard.clear());
  // Capture on the root: the button's own listener never runs.
  const filter = (e: MouseEvent): void => {
    if (guard.blocks(e.detail)) {
      e.stopPropagation();
      e.preventDefault();
    }
  };
  for (const root of roots) root.addEventListener("click", filter, { capture: true });
  return guard;
}
