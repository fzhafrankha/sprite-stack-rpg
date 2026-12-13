import type { LevelDef } from "../../types/level";
import { forest14 } from "./forest14";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-14 mirrored, until the real map is drawn. */
export const peaks14: LevelDef = mirrorLevel(forest14, "peaks-14", "Blizzard Shelf", false);
