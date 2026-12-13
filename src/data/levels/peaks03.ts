import type { LevelDef } from "../../types/level";
import { forest03 } from "./forest03";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-03 mirrored, until the real map is drawn. */
export const peaks03: LevelDef = mirrorLevel(forest03, "peaks-03", "Pale Hollow", false);
