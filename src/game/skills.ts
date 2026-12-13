import type { HeroStats, SkillId, Vec } from "../types/shared";

export interface SkillHit<T> {
  enemy: T;
  damage: number;
  slowMs: number;
  slowMul: number;
  burnMs: number;
}

/** Who a skill cast at `at` hits, and how. Pure: the battle applies the result. */
export function castSkill<T extends Vec & { hp: number }>(
  skill: SkillId,
  hero: HeroStats,
  at: Vec,
  enemies: readonly T[],
): SkillHit<T>[] {
  // Only the nova chills; the spin never slows, whatever the hero stats carry.
  const slow = skill === "frostNova" ? { slowMs: hero.slowMs, slowMul: hero.slowMul } : { slowMs: 0, slowMul: 1 };
  const burnMs = skill === "fireRing" ? hero.skillBurnMs : 0;
  // The shield only heals and blocks: a hit of 0 would look like a blow shrugged off.
  if (skill === "holyShield") return [];
  return enemies
    .filter((enemy) => enemy.hp > 0 && Math.hypot(enemy.x - at.x, enemy.y - at.y) <= hero.skillRadius)
    .map((enemy) => ({ enemy, damage: hero.skillDamage, burnMs, ...slow }));
}
