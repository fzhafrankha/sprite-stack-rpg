import type { HeroStats, SkillId, Vec } from "../types/shared";
import { nearestTarget } from "./combat";

export interface SkillHit<T> {
  enemy: T;
  damage: number;
  slowMs: number;
  slowMul: number;
  burnMs: number;
  holdMs: number;
}

/** Who a skill cast at `at` hits, and how; a chain's hits come in jump order. Pure: the battle applies the result. */
export function castSkill<T extends Vec & { hp: number }>(
  skill: SkillId,
  hero: HeroStats,
  at: Vec,
  enemies: readonly T[],
  sees: (from: Vec, to: Vec) => boolean = () => true,
): SkillHit<T>[] {
  // Only the nova chills; the spin never slows, whatever the hero stats carry.
  const slow = skill === "frostNova" ? { slowMs: hero.slowMs, slowMul: hero.slowMul } : { slowMs: 0, slowMul: 1 };
  const burnMs = skill === "fireRing" ? hero.skillBurnMs : 0;
  const holdMs = skill === "frostNova" || skill === "chainLightning" ? hero.skillHoldMs : 0;
  // The shield only heals and blocks: a hit of 0 would look like a blow shrugged off.
  if (skill === "holyShield") return [];
  const struck =
    skill === "chainLightning"
      ? chain(hero, at, enemies, sees)
      : enemies.filter((enemy) => enemy.hp > 0 && Math.hypot(enemy.x - at.x, enemy.y - at.y) <= hero.skillRadius);
  return struck.map((enemy) => ({ enemy, damage: hero.skillDamage, burnMs, holdMs, ...slow }));
}

/** The nearest enemy in reach, then from each struck one the nearest not yet struck, all in line of sight. */
function chain<T extends Vec & { hp: number }>(hero: HeroStats, at: Vec, enemies: readonly T[], sees: (from: Vec, to: Vec) => boolean): T[] {
  const struck: T[] = [];
  let from = at;
  let reach = hero.skillRadius;
  while (struck.length <= hero.skillJumps) {
    const next = nearestTarget(from, enemies.filter((enemy) => !struck.includes(enemy) && sees(from, enemy)), reach);
    if (!next) break;
    struck.push(next);
    from = next;
    reach = hero.skillJumpRange;
  }
  return struck;
}
