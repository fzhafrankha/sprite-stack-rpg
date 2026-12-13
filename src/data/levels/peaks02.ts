import type { LevelDef } from "../../types/level";
import { forest02 } from "./forest02";
import { mirrorLevel } from "./peaksStub";

/** Stand-in: forest-02 mirrored, until the real map is drawn. */
export const peaks02: LevelDef = mirrorLevel(forest02, "peaks-02", "Frostbite Ridge", false);
