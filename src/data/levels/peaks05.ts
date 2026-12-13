import type { LevelDef } from "../../types/level";
import { forest05 } from "./forest05";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-05 mirrored, until the real map is drawn. */
export const peaks05: LevelDef = mirrorLevel(forest05, "peaks-05", "Whiteout Gully", false);
