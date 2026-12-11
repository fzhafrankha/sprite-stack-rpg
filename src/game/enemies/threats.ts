import type { Vec } from "../../types/shared";
import type { Hazard } from "../battle";

/** Whether a point stands in a warned area: inside the circle, or within half its width of the line. */
export function inHazard(h: Hazard, p: Vec): boolean {
  if (h.shape === "circle") return Math.hypot(p.x - h.x, p.y - h.y) <= h.radius;
  const [dx, dy] = [Math.cos(h.angle), Math.sin(h.angle)];
  const along = Math.min(h.length, Math.max(0, (p.x - h.x) * dx + (p.y - h.y) * dy));
  return Math.hypot(p.x - (h.x + dx * along), p.y - (h.y + dy * along)) <= h.radius;
}
