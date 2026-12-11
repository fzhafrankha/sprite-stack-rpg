import { CHARACTER_IMAGES, CHARACTER_MODELS } from "../art/characters";
import { ENVIRONMENT_IMAGES, ENVIRONMENT_MODELS } from "../art/environment";
import type { ImageDef, StackModel } from "./math";

const ALL_MODELS = { ...CHARACTER_MODELS, ...ENVIRONMENT_MODELS } as const satisfies Record<string, StackModel>;
const ALL_IMAGES = { ...CHARACTER_IMAGES, ...ENVIRONMENT_IMAGES } as const satisfies Record<string, ImageDef>;

export type ModelName = keyof typeof ALL_MODELS;
export type ImageName = keyof typeof ALL_IMAGES;

/** Every stack source in public/art; each model faces +x at angle 0. */
export const MODELS: Record<ModelName, StackModel> = ALL_MODELS;

/** Every flat image in public/art, loaded as a sprite sheet. */
export const IMAGES: Record<ImageName, ImageDef> = ALL_IMAGES;
