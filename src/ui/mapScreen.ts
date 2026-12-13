import { MAP_PAGES } from "../art/environment";
import { BIOMES, biomeAt, biomeOf, firstLevelOf, LEVELS } from "../data/levels";
import { next } from "../flow/flow";
import { parseLevel } from "../game/levelMap";
import type { App } from "../types/app";
import type { FlowEvent, Screen } from "../types/flow";
import type { BiomeDef } from "../types/level";
import type { SaveData } from "../types/shared";
import { button, el } from "./dom";

/** "Cursed Forest 3", or the biome's name alone when it has one level (the castle). */
export function levelName(level: number): string {
  const biome = biomeAt(level);
  return biome.levels.length === 1 ? biome.name : `${biome.name} ${level - firstLevelOf(biome) + 1}`;
}

/** A page opens once its first level is open. */
export const pageOpen = (biome: BiomeDef, unlocked: number): boolean => firstLevelOf(biome) < unlocked;

/** The page a map screen shows: the one asked for if it is open, else the biome of the newest open level. */
export function mapPage(screen: Extract<Screen, { kind: "map" }>, save: SaveData): BiomeDef {
  const { unlocked } = save.progress;
  const asked = screen.biome && biomeOf(screen.biome);
  return asked && pageOpen(asked, unlocked) ? asked : biomeAt(Math.max(0, unlocked - 1));
}

/** "Locked", the chests found on a cleared level ("2/3"), or nothing. */
function tagOf(app: App, level: number): string {
  const { progress } = app.save;
  if (level >= progress.unlocked) return "Locked";
  const def = LEVELS[level]!;
  if (!progress.cleared.includes(def.id)) return "";
  return `${progress.chests[def.id]?.length ?? 0}/${parseLevel(def).chests.length}`;
}

/**
 * One page of the level map: a button on every node of the biome's picture, the other pages, and Shop,
 * Settings and Back. Left and right arrow keys turn the page. The picture itself is MenuScene's. Returns what removes it.
 */
export function renderMap(root: HTMLElement, app: App, screen: Extract<Screen, { kind: "map" }>): () => void {
  const go = (event: FlowEvent): void => app.go(next(screen, event, app.save));
  const biome = mapPage(screen, app.save);
  const first = firstLevelOf(biome);
  const panel = el(root, "div", "screen map");
  // The stage is the 16:9 picture the canvas draws, so a node's share of it matches the picture.
  const stage = el(panel, "div", "map-stage");
  const { unlocked } = app.save.progress;
  let focus: HTMLButtonElement | null = null;
  MAP_PAGES[biome.id].nodes.forEach(({ x, y }, i) => {
    const level = first + i;
    const locked = level >= unlocked;
    const tag = tagOf(app, level);
    const label = biome.levels.length === 1 ? biome.name[0]! : String(i + 1);
    const node = button(stage, app, label, () => go({ type: "pick", level }), "node");
    node.style.setProperty("--x", `${(x / 480) * 100}%`);
    node.style.setProperty("--y", `${(y / 270) * 100}%`);
    node.disabled = locked;
    node.setAttribute("aria-label", `${levelName(level)}${tag ? `, ${locked ? "locked" : `chests ${tag}`}` : ""}`);
    if (tag) el(node, "span", "tag", tag);
    // The newest open level is where the player is headed.
    if (!locked) focus = node;
  });
  const bar = el(panel, "div", "map-bar");
  const index = BIOMES.indexOf(biome);
  /** A button to the neighbouring page, on an arrow key too; a locked page says so and stays shut. */
  const turn = (to: BiomeDef | undefined, key: "ArrowLeft" | "ArrowRight"): HTMLButtonElement | null => {
    if (!to) return null;
    const open = pageOpen(to, unlocked);
    const name = open ? to.name : `${to.name} (locked)`;
    const label = key === "ArrowLeft" ? `\u2190 ${name}` : `${name} \u2192`;
    const b = button(bar, app, label, () => app.go({ kind: "map", biome: to.id }), "page");
    b.disabled = !open;
    b.setAttribute("aria-keyshortcuts", key);
    return b;
  };
  const turns: Record<string, HTMLButtonElement | null> = {
    ArrowLeft: turn(BIOMES[index - 1], "ArrowLeft"),
    ArrowRight: turn(BIOMES[index + 1], "ArrowRight"),
  };
  panel.addEventListener("keydown", (e) => {
    const target = turns[e.key];
    if (!target) return;
    e.preventDefault();
    // click() does nothing on a disabled button.
    if (!e.repeat) target.click();
  });
  button(bar, app, "Shop", () => go({ type: "shop" }));
  button(bar, app, "Settings", () => go({ type: "settings" }));
  button(bar, app, "Back", () => go({ type: "back" }));
  (focus as HTMLButtonElement | null)?.focus();
  return () => panel.remove();
}
