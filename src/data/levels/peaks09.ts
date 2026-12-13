import type { LevelDef } from "../../types/level";
import { forest09 } from "./forest09";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-09 mirrored, until the real map is drawn. */
export const peaks09: LevelDef = mirrorLevel(forest09, "peaks-09", "Hoarfrost Vale", false);
