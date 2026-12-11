import { MAP_NODES } from "../art/environment";
import { LEVELS } from "../data/levels";
import { next } from "../flow/flow";
import { parseLevel } from "../game/levelMap";
import type { App } from "../types/app";
import type { FlowEvent, Screen } from "../types/flow";
import { button, el } from "./dom";

export const levelName = (level: number): string => (level === LEVELS.length - 1 ? "Castle" : `Level ${level + 1}`);

/** "Locked", the chests found on a cleared level ("2/3"), or nothing. */
function tagOf(app: App, level: number): string {
  const { progress } = app.save;
  if (level >= progress.unlocked) return "Locked";
  const def = LEVELS[level]!;
  if (!progress.cleared.includes(def.id)) return "";
  return `${progress.chests[def.id]?.length ?? 0}/${parseLevel(def).chests.length}`;
}

/** The level map: a button on every node of the map picture, and Shop, Settings and Back. Returns what removes it. */
export function renderMap(root: HTMLElement, app: App): () => void {
  const screen: Screen = { kind: "map" };
  const go = (event: FlowEvent): void => app.go(next(screen, event, app.save));
  const panel = el(root, "div", "screen map");
  // The stage is the 16:9 picture the canvas draws, so a node's share of it matches the picture.
  const stage = el(panel, "div", "map-stage");
  const { unlocked } = app.save.progress;
  let focus: HTMLButtonElement | null = null;
  MAP_NODES.forEach(({ x, y }, level) => {
    const locked = level >= unlocked;
    const tag = tagOf(app, level);
    const node = button(stage, app, level === LEVELS.length - 1 ? "C" : String(level + 1), () => go({ type: "pick", level }), "node");
    node.style.setProperty("--x", `${(x / 480) * 100}%`);
    node.style.setProperty("--y", `${(y / 270) * 100}%`);
    node.disabled = locked;
    node.setAttribute("aria-label", `${levelName(level)}${tag ? `, ${locked ? "locked" : `chests ${tag}`}` : ""}`);
    if (tag) el(node, "span", "tag", tag);
    // The newest open level is where the player is headed.
    if (!locked) focus = node;
  });
  const bar = el(panel, "div", "map-bar");
  button(bar, app, "Shop", () => go({ type: "shop" }));
  button(bar, app, "Settings", () => go({ type: "settings" }));
  button(bar, app, "Back", () => go({ type: "back" }));
  (focus as HTMLButtonElement | null)?.focus();
  return () => panel.remove();
}
