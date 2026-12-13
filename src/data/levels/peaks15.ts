import type { LevelDef } from "../../types/level";
import { forest04 } from "./forest04";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-04 mirrored, until the real map is drawn. */
export const peaks15: LevelDef = mirrorLevel(forest04, "peaks-15", "Shaman's Cairn", true);
