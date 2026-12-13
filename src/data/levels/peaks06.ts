import type { LevelDef } from "../../types/level";
import { forest06 } from "./forest06";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-06 mirrored, until the real map is drawn. */
export const peaks06: LevelDef = mirrorLevel(forest06, "peaks-06", "Glacier Bridge", false);
