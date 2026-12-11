import type { LevelDef } from "../../types/level";
import { forest01 } from "./forest01";
import { forest02 } from "./forest02";
import { forest03 } from "./forest03";
import { forest04 } from "./forest04";
import { forest05 } from "./forest05";
import { forest06 } from "./forest06";
import { forest07 } from "./forest07";
import { forest08 } from "./forest08";
import { forest09 } from "./forest09";
import { forest10 } from "./forest10";
import { forest11 } from "./forest11";
import { forest12 } from "./forest12";
import { forest13 } from "./forest13";
import { forest14 } from "./forest14";
import { forest15 } from "./forest15";
import { castle } from "./castle";

/** Every level in play order: forest-01 .. forest-15, then the castle. */
export const LEVELS: readonly LevelDef[] = [
  forest01, forest02, forest03, forest04, forest05,
  forest06, forest07, forest08, forest09, forest10,
  forest11, forest12, forest13, forest14, forest15,
  castle,
];
