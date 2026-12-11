/** A sprite stack source: a horizontal strip of `slices` frames, frame 0 at the bottom. */
export interface StackModel {
  key: string;
  frameW: number;
  frameH: number;
  slices: number;
}

export const ANGLE_STEPS = 32;

const STEP_RAD = (Math.PI * 2) / ANGLE_STEPS;

export function angleToStep(rad: number): number {
  const step = Math.round(rad / STEP_RAD) % ANGLE_STEPS;
  return (step + ANGLE_STEPS) % ANGLE_STEPS;
}

/** Baked frame size that fits any rotation; `originY` anchors the centre of the bottom slice. */
export function bakedSize(m: StackModel): { w: number; h: number; originY: number } {
  const w = Math.ceil(Math.hypot(m.frameW, m.frameH));
  const h = w + m.slices - 1;
  return { w, h, originY: (h - w / 2) / h };
}
