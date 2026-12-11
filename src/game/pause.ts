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

/** What covers the game. The end screens wait delayMs, so the last damage number is seen. */
export function screenFor(f: {
  portrait: boolean;
  menu: boolean;
  phase: Phase;
  sinceEndMs: number;
  delayMs: number;
}): "none" | "pause" | "win" | "dead" | "rotate" {
  if (f.portrait) return "rotate";
  if (f.menu) return "pause";
  if (f.phase === "playing" || f.sinceEndMs < f.delayMs) return "none";
  return f.phase === "won" ? "win" : "dead";
}

/** The reasons to pause that come from the page: a portrait screen or a hidden tab. */
export function pauseReasons(): { portrait: boolean; hidden: boolean } {
  portraitQuery ??= window.matchMedia("(orientation: portrait)");
  return { portrait: portraitQuery.matches, hidden: document.visibilityState === "hidden" };
}
let portraitQuery: MediaQueryList | null = null;

/** Calls `changed` when the tab hides or shows, or the screen turns. Returns the unsubscribe. */
export function watchPause(changed: () => void): () => void {
  const portrait = window.matchMedia("(orientation: portrait)");
  document.addEventListener("visibilitychange", changed);
  portrait.addEventListener("change", changed);
  return () => {
    document.removeEventListener("visibilitychange", changed);
    portrait.removeEventListener("change", changed);
  };
}
