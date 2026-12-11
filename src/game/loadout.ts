import { ARMOR, SKILLS, SWORDS } from "../config/shop";
import type { Balance, HeroStats, SaveData } from "../types/shared";

/** The hero a battle uses, built from the save's hero, sword, armor and skill tier. */
// shortcut: always the knight with a base iron sword, no armor and a base skill; the shop stream reads the save.
export function resolveHero(_save: SaveData, balance: Balance): HeroStats {
  const def = balance.heroes.knight;
  const skill = SKILLS[def.skill];
  return {
    ...def,
    id: "knight",
    attackDamage: SWORDS.iron.damage[0],
    swordModel: SWORDS.iron.model,
    skillDamage: skill.damage[0],
    skillRadius: skill.radius[0],
    skillCooldownMs: skill.cooldownMs[0],
    slowMs: skill.slowMs[0],
    slowMul: skill.slowMul,
    damageTakenMul: ARMOR.damageTakenMul[0],
  };
}
