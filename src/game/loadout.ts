import { ACCESSORIES, type AccessoryDef, ARMOR, ARMORS, ECONOMY, SKILLS, SWORDS } from "../config/shop";
import type { Balance, HeroStats, ResistId, SaveData } from "../types/shared";

/** The fields gear adds to a hero, as a hero without any gear has them. */
export const NO_GEAR = {
  onHit: null,
  knockbackMul: 1,
  doubleEvery: 0,
  bossMul: 1,
  skillBurnMs: 0,
  skillHeal: 0,
  skillShieldMs: 0,
  skillHoldMs: 0,
  skillJumps: 0,
  skillJumpRange: 0,
  resist: { cold: 1, heat: 1, poison: 1, burn: 1 },
  coinMul: 1,
  slideMul: 1,
} as const satisfies Partial<HeroStats>;

/**
 * The hero a battle uses, built from the save's hero, sword, armor, accessory and skill tier and the assist
 * setting. Gear is folded into plain numbers here, so the battle only reads values.
 */
export function resolveHero(save: SaveData, balance: Balance): HeroStats {
  const def = balance.heroes[save.hero];
  const sword = SWORDS[save.sword];
  const skill = SKILLS[def.skill];
  const skillTier = save.skills[save.hero];
  const worn = save.wornArmor === null ? null : ARMORS[save.wornArmor];
  const acc: Partial<AccessoryDef> = save.accessory === null ? {} : ACCESSORIES[save.accessory];
  const resist: Record<ResistId, number> = { cold: 1, heat: 1, poison: 1, burn: 1 };
  if (worn) resist[worn.resist] *= worn.resistMul;
  if (worn?.alsoResist) resist[worn.alsoResist] *= worn.resistMul;
  if (acc.resist !== undefined) resist[acc.resist] *= acc.resistMul ?? 1;
  return {
    ...def,
    id: save.hero,
    maxHp: def.maxHp + (acc.maxHpBonus ?? 0),
    speed: def.speed * (acc.speedMul ?? 1),
    attackDamage: sword.damage[save.swords[save.sword] ?? 0],
    swordModel: sword.model,
    onHit: sword.onHit ?? null,
    knockbackMul: sword.knockbackMul ?? NO_GEAR.knockbackMul,
    doubleEvery: sword.doubleEvery ?? NO_GEAR.doubleEvery,
    bossMul: sword.bossMul ?? NO_GEAR.bossMul,
    skillDamage: skill.damage[skillTier],
    skillRadius: skill.radius[skillTier],
    skillCooldownMs: skill.cooldownMs[skillTier],
    slowMs: skill.slowMs[skillTier],
    slowMul: skill.slowMul,
    skillBurnMs: skill.burnMs[skillTier],
    skillHeal: skill.heal[skillTier],
    skillShieldMs: skill.shieldMs[skillTier],
    skillHoldMs: skill.holdMs[skillTier],
    skillJumps: skill.jumps,
    skillJumpRange: skill.jumpRange,
    damageTakenMul: (worn ? worn.damageTakenMul : ARMOR.damageTakenMul[save.armor]) * (save.settings.assist ? ECONOMY.assistDamageMul : 1),
    resist,
    coinMul: acc.coinMul ?? 1,
    slideMul: acc.slideMul ?? 1,
  };
}
