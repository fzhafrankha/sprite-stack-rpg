import type { LevelDef } from "../../types/level";
import { forest11 } from "./forest11";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-11 mirrored, until the real map is drawn. */
export const peaks11: LevelDef = mirrorLevel(forest11, "peaks-11", "Wolf Den Pass", false);
