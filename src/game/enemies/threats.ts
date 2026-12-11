import type { Vec } from "../../types/shared";
import { COMBAT } from "../../config/enemies";
import type { Hazard } from "../battle";
import { TILE_SIZE } from "../levelMap";
import type { Grid } from "../path";

/** Whether a point stands in a warned area: inside the circle, or within half its width of the line. */
export function inHazard(h: Hazard, p: Vec): boolean {
  if (h.shape === "circle") return Math.hypot(p.x - h.x, p.y - h.y) <= h.radius;
  const [dx, dy] = [Math.cos(h.angle), Math.sin(h.angle)];
  const along = Math.min(h.length, Math.max(0, (p.x - h.x) * dx + (p.y - h.y) * dy));
  return Math.hypot(p.x - (h.x + dx * along), p.y - (h.y + dy * along)) <= h.radius;
}

/** Whether a body of half-width `half` can slide from a to b without touching a wall. */
export function openBetween(grid: Grid, a: Vec, b: Vec, half: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / COMBAT.losStepPx));
  for (let i = 0; i <= steps; i++) {
    const x = a.x + ((b.x - a.x) * i) / steps;
    const y = a.y + ((b.y - a.y) * i) / steps;
    for (const dx of [-half, half - 0.01]) {
      for (const dy of [-half, half - 0.01]) {
        if (grid.solid(Math.floor((x + dx) / TILE_SIZE), Math.floor((y + dy) / TILE_SIZE))) return false;
      }
    }
  }
  return true;
}
