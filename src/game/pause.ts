import type { Phase } from "./battle";

export function isPaused(f: { user: boolean; hidden: boolean; portrait: boolean }): boolean {
  return f.user || f.hidden || f.portrait;
}

/**
 * Whether the pause menu is open. Leaving the tab or turning the phone mid-fight opens it,
 * so a windup cannot land the instant the player is back: play resumes only on a press.
 */
export function nextMenu(
  open: boolean,
  f: { pressed: boolean; hidden: boolean; portrait: boolean; phase: Phase },
): boolean {
  if (f.phase !== "playing") return open;
  if (f.hidden || f.portrait) return true;
  return f.pressed ? !open : open;
}
