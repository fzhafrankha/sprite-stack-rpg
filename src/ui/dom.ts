import type { App } from "../types/app";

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

/** A button that clicks and runs `run`. A key still held from the screen before must not press it again. */
export function button(parent: Node, app: App, label: string, run: () => void, className = ""): HTMLButtonElement {
  const b = el(parent, "button", className, label);
  b.type = "button";
  // Key repeat of a held Enter or Space would otherwise click this button on its own.
  b.addEventListener("keydown", (e) => {
    if (e.repeat) e.preventDefault();
  });
  b.addEventListener("click", () => {
    app.sfx.play("click");
    run();
  });
  return b;
}
