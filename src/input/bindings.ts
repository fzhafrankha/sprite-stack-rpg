import type { ControlsMode } from "../types/shared";
import { isGameKey, type Action, type InputState } from "./InputState";
import { shouldShowTouch } from "./visibility";

/** Share of the stick radius a thumb can rest in without moving the hero. */
const STICK_DEAD_ZONE = 0.15;
/** Knob travel as a percentage of its own size, so it stops at the rim of the base. */
const KNOB_TRAVEL = 75;

export function bindControls(root: HTMLElement, input: InputState, getMode: () => ControlsMode): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;
  const coarse = window.matchMedia("(pointer: coarse)");
  const stick = root.querySelector<HTMLElement>("[data-stick]");
  const knob = stick?.querySelector<HTMLElement>(".knob");
  const touchOnly = root.querySelectorAll<HTMLElement>("[data-touch]");
  const buttons = new Map<number, HTMLElement>();
  let stickPointer: number | null = null;
  let lastInput: "touch" | "key" | null = null;

  function moveStick(x: number, y: number): void {
    input.setStick(x, y);
    if (knob) knob.style.transform = `translate(${x * KNOB_TRAVEL}%, ${y * KNOB_TRAVEL}%)`;
  }

  function steer(e: PointerEvent): void {
    if (!stick || e.pointerId !== stickPointer) return;
    const box = stick.getBoundingClientRect();
    const radius = box.width / 2;
    const x = (e.clientX - box.left - radius) / radius;
    const y = (e.clientY - box.top - radius) / radius;
    const length = Math.hypot(x, y);
    const scale = length < STICK_DEAD_ZONE ? 0 : 1 / Math.max(1, length);
    moveStick(x * scale, y * scale);
  }

  function lift(pointerId: number): void {
    input.release(pointerId);
    const button = buttons.get(pointerId);
    buttons.delete(pointerId);
    if (button && ![...buttons.values()].includes(button)) button.classList.remove("held");
    if (pointerId === stickPointer) {
      stickPointer = null;
      moveStick(0, 0);
    }
  }

  function liftAll(): void {
    for (const pointerId of [...buttons.keys()]) lift(pointerId);
    if (stickPointer !== null) lift(stickPointer);
  }

  function resetAll(): void {
    liftAll();
    input.reset();
  }

  function refresh(): void {
    const hide = !shouldShowTouch(getMode(), { primaryCoarse: coarse.matches, lastInput });
    let vanished = false;
    for (const el of touchOnly) {
      vanished ||= hide && !el.hidden;
      el.hidden = hide;
    }
    // A hidden control may never see its finger lift. Held keys are left alone.
    if (vanished) liftAll();
  }

  function grab(el: HTMLElement, e: PointerEvent): void {
    e.preventDefault();
    lift(e.pointerId);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; the window listeners below still release it.
    }
  }

  for (const button of root.querySelectorAll<HTMLElement>("[data-action]")) {
    button.addEventListener(
      "pointerdown",
      (e) => {
        grab(button, e);
        input.press(button.dataset.action as Action, e.pointerId);
        buttons.set(e.pointerId, button);
        button.classList.add("held");
      },
      { signal },
    );
  }

  stick?.addEventListener(
    "pointerdown",
    (e) => {
      // A finger whose lift never arrived must not block the stick.
      if (stickPointer !== null) lift(stickPointer);
      grab(stick, e);
      stickPointer = e.pointerId;
      steer(e);
    },
    { signal },
  );

  // lostpointercapture bubbles: ignore the one a child fires when capture moves up to the control.
  for (const el of root.querySelectorAll<HTMLElement>("[data-action], [data-stick]")) {
    el.addEventListener(
      "lostpointercapture",
      (e) => {
        if (e.target === el) lift(e.pointerId);
      },
      { signal },
    );
  }

  window.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });

  window.addEventListener("pointermove", steer, { signal });
  window.addEventListener("pointerup", (e) => lift(e.pointerId), { signal });
  window.addEventListener("pointercancel", (e) => lift(e.pointerId), { signal });
  window.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType !== "mouse") lastInput = "touch";
      refresh();
    },
    { signal },
  );

  window.addEventListener(
    "keydown",
    (e) => {
      // Leave browser shortcuts alone.
      if (e.metaKey || e.ctrlKey || !isGameKey(e.code)) return;
      const target = e.target instanceof Element ? e.target : null;
      // Typing into a form field is not playing.
      if (target?.closest("input, select, textarea")) return;
      // Menu buttons keep their native Space behaviour.
      if (!target?.closest("button")) e.preventDefault();
      if (e.repeat) return;
      lastInput = "key";
      refresh();
      input.setKey(e.code, true);
    },
    { signal },
  );
  window.addEventListener(
    "keyup",
    (e) => {
      // macOS swallows the keyup of keys released while Command is down.
      if (e.key === "Meta") resetAll();
      else input.setKey(e.code, false);
    },
    { signal },
  );

  window.addEventListener("blur", resetAll, { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) resetAll();
    },
    { signal },
  );

  // A menu can change the mode; these reach the window after the menu's own handler ran.
  window.addEventListener("click", refresh, { signal });
  window.addEventListener("change", refresh, { signal });
  coarse.addEventListener("change", refresh, { signal });
  refresh();

  return () => {
    listeners.abort();
    resetAll();
  };
}
