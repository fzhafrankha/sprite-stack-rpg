import type { Balance } from "../types/shared";
import { ENEMIES } from "./enemies";
import { HEROES, POTION } from "./shop";

/** The numbers a battle needs, gathered from their configs; each is checked where it is defined. */
export const BALANCE: Balance = { heroes: HEROES, enemies: ENEMIES, potion: POTION };
