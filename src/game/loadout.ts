import { ARMOR, ECONOMY, SKILLS, SWORDS } from "../config/shop";
import type { Balance, HeroStats, SaveData } from "../types/shared";

/** The hero a battle uses, built from the save's hero, sword, armor and skill tier and the assist setting. */
export function resolveHero(save: SaveData, balance: Balance): HeroStats {
  const def = balance.heroes[save.hero];
  const sword = SWORDS[save.sword];
  const skill = SKILLS[def.skill];
  const skillTier = save.skills[save.hero];
  return {
    ...def,
    id: save.hero,
    attackDamage: sword.damage[save.swords[save.sword] ?? 0],
    swordModel: sword.model,
    skillDamage: skill.damage[skillTier],
    skillRadius: skill.radius[skillTier],
    skillCooldownMs: skill.cooldownMs[skillTier],
    slowMs: skill.slowMs[skillTier],
    slowMul: skill.slowMul,
    damageTakenMul: ARMOR.damageTakenMul[save.armor] * (save.settings.assist ? ECONOMY.assistDamageMul : 1),
  };
}
