/** A sprite stack source: a horizontal strip of `slices` frames, frame 0 at the bottom. */
export interface StackModel {
  key: string;
  frameW: number;
  frameH: number;
  slices: number;
  /** Only for models that walk: the legs are the two y halves of the lowest slices. */
  legs?: {
    slices: number;
    /** Columns behind this x (a cape) stay put. */
    fromX: number;
    /** How far a foot moves forward or back, in texels. */
    stridePx: number;
  };
}

/** A flat image in public/art, cut into frameW x frameH frames, row by row. w and h are the whole file. */
export interface ImageDef {
  key: string;
  frameW: number;
  frameH: number;
  w: number;
  h: number;
}

export const ANGLE_STEPS = 32;

/** Texture rows of a walking model: 0 stands, 1 and 2 are the two steps. */
export const poseCount = (m: StackModel): number => (m.legs ? 3 : 1);

const WALK_CYCLE = [1, 0, 2, 0] as const;

/** Pose after walking `walkedPx`, holding each pose for `posePx`. */
export function walkPose(walkedPx: number, posePx: number): number {
  return WALK_CYCLE[Math.floor(walkedPx / posePx) % WALK_CYCLE.length]!;
}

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
