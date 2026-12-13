import type { LevelDef } from "../../types/level";
import { forest01 } from "./forest01";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-01 mirrored, until the real map is drawn. */
export const peaks01: LevelDef = mirrorLevel(forest01, "peaks-01", "Snowline Trail", false);
