import type { LevelDef } from "../../types/level";
import { forest12 } from "./forest12";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-12 mirrored, until the real map is drawn. */
export const peaks12: LevelDef = mirrorLevel(forest12, "peaks-12", "Frozen Falls", false);
