import type { LevelDef } from "../../types/level";
import { forest08 } from "./forest08";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-08 mirrored, until the real map is drawn. */
export const peaks19: LevelDef = mirrorLevel(forest08, "peaks-19", "Giant's Stair", true);
