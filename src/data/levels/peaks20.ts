import type { LevelDef } from "../../types/level";
import { forest15 } from "./forest15";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-15 mirrored, until the real map is drawn. */
export const peaks20: LevelDef = mirrorLevel(forest15, "peaks-20", "Frost Giant's Throne", false);
