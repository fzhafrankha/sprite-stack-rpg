import type { Vec } from "../types/shared";

export { clampDelta } from "./time";

export function nearestTarget<T extends Vec & { hp: number }>(
  from: Vec,
  targets: readonly T[],
  maxDist: number,
): T | null {
  let best: T | null = null;
  let bestDist = maxDist;
  for (const target of targets) {
    const dist = Math.hypot(target.x - from.x, target.y - from.y);
    if (target.hp > 0 && dist <= bestDist) {
      best = target;
      bestDist = dist;
    }
  }
  return best;
}

export function applyDamage(hp: number, damage: number): number {
  return Math.max(0, hp - damage);
}

export class Cooldown {
  private readyAt = 0;

  constructor(private readonly ms: number) {}

  tryUse(now: number): boolean {
    if (now < this.readyAt) return false;
    this.readyAt = now + this.ms;
    return true;
  }

  remaining(now: number): number {
    return Math.max(0, this.readyAt - now);
  }
}

export function usePotion(
  hp: number,
  maxHp: number,
  count: number,
  heal: number,
): { hp: number; count: number } {
  if (count <= 0 || hp >= maxHp) return { hp, count };
  return { hp: Math.min(maxHp, hp + heal), count: count - 1 };
}
