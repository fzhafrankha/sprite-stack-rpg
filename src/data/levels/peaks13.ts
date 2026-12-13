import type { LevelDef } from "../../types/level";
import { forest13 } from "./forest13";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-13 mirrored, until the real map is drawn. */
export const peaks13: LevelDef = mirrorLevel(forest13, "peaks-13", "Crystal Span", false);
