import { MAP_PAGES } from "../art/environment";
import { BIOMES, biomeAt, biomeOf, firstLevelOf, LEVELS } from "../data/levels";
import { next } from "../flow/flow";
import { parseLevel } from "../game/levelMap";
import type { App } from "../types/app";
import type { FlowEvent, Screen } from "../types/flow";
import type { BiomeDef, BiomeId } from "../types/level";
import type { SaveData } from "../types/shared";
import { button, el } from "./dom";

/** "Cursed Forest 3", or the biome's name alone when it has one level (the castle). */
export function levelName(level: number): string {
  const biome = biomeAt(level);
  return biome.levels.length === 1 ? biome.name : `${biome.name} ${level - firstLevelOf(biome) + 1}`;
}

/** The page a map screen shows: the one asked for, else the biome of the newest open level. */
export function mapPage(screen: Extract<Screen, { kind: "map" }>, save: SaveData): BiomeDef {
  return screen.biome ? biomeOf(screen.biome) : biomeAt(Math.max(0, save.progress.unlocked - 1));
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
 * Settings and Back. The picture itself is MenuScene's. Returns what removes it.
 * shortcut: a bare skeleton (plain page buttons, no transition); the flow stream finishes the paging.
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
  const page = (to: BiomeId): void => app.go({ kind: "map", biome: to });
  const prev = BIOMES[index - 1];
  const after = BIOMES[index + 1];
  if (prev) button(bar, app, `< ${prev.name}`, () => page(prev.id));
  // A page opens once its first level is open.
  if (after && firstLevelOf(after) < unlocked) button(bar, app, `${after.name} >`, () => page(after.id));
  button(bar, app, "Shop", () => go({ type: "shop" }));
  button(bar, app, "Settings", () => go({ type: "settings" }));
  button(bar, app, "Back", () => go({ type: "back" }));
  (focus as HTMLButtonElement | null)?.focus();
  return () => panel.remove();
}
