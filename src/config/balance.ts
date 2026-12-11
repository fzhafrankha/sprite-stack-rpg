import type { Balance } from "../types/shared";
import { validateBalance } from "./validate";

/** All tunable gameplay numbers. Checked on load so bad data fails at boot. */
export const BALANCE: Balance = validateBalance({
  heroes: {
    knight: {
      maxHp: 100,
      speed: 90,
      attackDamage: 20,
      attackRange: 28,
      attackCooldownMs: 400,
      dashSpeed: 260,
      dashMs: 160,
      dashCooldownMs: 900,
      skillDamage: 35,
      skillRadius: 48,
      skillCooldownMs: 5000,
    },
  },
  enemies: {
    grunt: {
      maxHp: 40,
      speed: 45,
      damage: 10,
      attackRange: 18,
      windupMs: 500,
      cooldownMs: 1200,
      coins: 5,
    },
  },
  potion: { heal: 40, maxCarry: 3, start: 1 },
});
