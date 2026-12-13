import type { LevelDef } from "../../types/level";
import { forest06 } from "./forest06";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-06 mirrored, until the real map is drawn. */
export const peaks17: LevelDef = mirrorLevel(forest06, "peaks-17", "Windscour Col", true);
