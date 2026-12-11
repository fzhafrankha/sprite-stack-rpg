import type { App } from "../types/app";

/** Presses that arrive this soon after a screen appears and come from the keyboard are ignored. */
const KEY_GRACE_MS = 200;

/** Adds a child element to `parent`. */
export function el<K extends keyof HTMLElementTagNameMap>(
  parent: Node,
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const doc = parent.ownerDocument ?? (parent as Document);
  const child = parent.appendChild(doc.createElement(tag));
  if (className) child.className = className;
  if (text) child.textContent = text;
  return child;
}

/** A button that clicks and runs `run`. A Space still held from the screen before must not press it. */
export function button(parent: Node, app: App, label: string, run: () => void, className = ""): HTMLButtonElement {
  const b = el(parent, "button", className, label);
  b.type = "button";
  const born = performance.now();
  b.addEventListener("click", (e) => {
    if (e.detail === 0 && performance.now() - born < KEY_GRACE_MS) return;
    app.sfx.play("click");
    run();
  });
  return b;
}
