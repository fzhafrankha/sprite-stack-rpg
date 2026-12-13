import type { LevelDef } from "../../types/level";
import { forest07 } from "./forest07";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-07 mirrored, until the real map is drawn. */
export const peaks18: LevelDef = mirrorLevel(forest07, "peaks-18", "Summit Path", true);
