import type { LevelDef } from "../../types/level";
import { forest10 } from "./forest10";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-10 mirrored, until the real map is drawn. */
export const peaks10: LevelDef = mirrorLevel(forest10, "peaks-10", "Avalanche Run", false);
