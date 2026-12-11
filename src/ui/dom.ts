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

/** A button that clicks and runs `run`. Keys held from the screen before are filtered by the router's key guard. */
export function button(parent: Node, app: App, label: string, run: () => void, className = ""): HTMLButtonElement {
  const b = el(parent, "button", className, label);
  b.type = "button";
  b.addEventListener("click", () => {
    app.sfx.play("click");
    run();
  });
  return b;
}
