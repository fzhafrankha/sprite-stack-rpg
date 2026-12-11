import type { HeroStats, SkillId, Vec } from "../types/shared";

export interface SkillHit<T> {
  enemy: T;
  damage: number;
  slowMs: number;
  slowMul: number;
}

/** Who a skill cast at `at` hits, and how. Pure: the battle applies the result. */
// shortcut: frostNova hits like spinSlash for now, slow included from the hero's stats.
export function castSkill<T extends Vec & { hp: number }>(
  _skill: SkillId,
  hero: HeroStats,
  at: Vec,
  enemies: readonly T[],
): SkillHit<T>[] {
  return enemies
    .filter((enemy) => enemy.hp > 0 && Math.hypot(enemy.x - at.x, enemy.y - at.y) <= hero.skillRadius)
    .map((enemy) => ({ enemy, damage: hero.skillDamage, slowMs: hero.slowMs, slowMul: hero.slowMul }));
}
