import type { ControlsMode } from "../types/shared";

export function shouldShowTouch(
  mode: ControlsMode,
  env: { primaryCoarse: boolean; lastInput: "touch" | "key" | null },
): boolean {
  if (mode !== "auto") return mode === "always";
  return env.lastInput === null ? env.primaryCoarse : env.lastInput === "touch";
}
