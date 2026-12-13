import { BOSSES, COMBAT, SHOT_MODELS } from "../../config/enemies";
import { BODY_SIZE } from "../../config/feel";
import type { Vec } from "../../types/shared";
import type { Enemy } from "../battle";
import { stand, toward } from "./common";
import type { AttackDef, AttackId, Brain, BrainOut } from "./types";

type BossId = keyof typeof BOSSES;
type Hazard = NonNullable<BrainOut["hazard"]>[number];

/** What a boss remembers besides its BrainState. Keyed by the enemy, so a new fight starts clean. */
interface Memory {
  /** Index of the phase in force. */
  phase: number;
  attack: AttackId | null;
  last: AttackId | null;
  /** Angle taken when the attack began. */
  aim: number;
  /** The charge in progress has already hit. */
  struck: boolean;
}

const memories = new WeakMap<Enemy, Memory>();
const MELEE: readonly AttackId[] = ["slam", "cleave"];

function memory(boss: Enemy): Memory {
  let m = memories.get(boss);
  if (!m) memories.set(boss, (m = { phase: 0, attack: null, last: null, aim: 0, struck: false }));
  return m;
}

/**
 * The lowest hp a hit may leave the boss with: the point where its next phase begins. One burst of
 * damage therefore ends at the phase change, and the next phase has to be fought through too.
 */
export function hpFloor(boss: Enemy, maxHp: number): number {
  const phases = BOSSES[boss.kind as BossId]?.phases;
  const next = phases?.[(memories.get(boss)?.phase ?? 0) + 1];
  return next ? phaseStart(next.hpBelow, maxHp) : 0;
}

/** The hp at which a phase begins, whole: the floor of the phase before it and the trigger of this one. */
const phaseStart = (hpBelow: number, maxHp: number): number => Math.floor(hpBelow * maxHp);

const circle = (x: number, y: number, radius: number, delayMs: number, damage: number): Hazard => ({
  shape: "circle",
  x,
  y,
  radius,
  angle: 0,
  length: 0,
  delayMs,
  damage,
});

/** The warnings of an attack's whole cast, if it has any on the ground. Fire circles fall on and round the hero. */
function hazardsOf(kind: AttackId, a: AttackDef, from: Vec, hero: Vec, aim: number, windupMs: number, rng: () => number): Hazard[] {
  switch (kind) {
    case "slam":
    case "cleave":
      return [circle(from.x, from.y, a.radius, windupMs, a.damage)];
    case "charge":
      // Only the strip: the damage comes with the boss, when the dash reaches the hero.
      return [{ shape: "line", x: from.x, y: from.y, radius: a.radius, angle: aim, length: a.length, delayMs: windupMs, damage: 0 }];
    case "shockLine":
      return [{ shape: "line", x: from.x, y: from.y, radius: a.radius, angle: aim, length: a.length, delayMs: windupMs, damage: a.damage }];
    case "fireField":
      return Array.from({ length: a.count }, (_, i) => {
        const [angle, spread] = [rng() * Math.PI * 2, i === 0 ? 0 : COMBAT.fireSpreadPx * rng()];
        return circle(hero.x + Math.cos(angle) * spread, hero.y + Math.sin(angle) * spread, a.radius, windupMs, a.damage);
      });
    default:
      return [];
  }
}

/**
 * Goblin King and Monster Lord: walk up, choose an attack, warn for its whole windup, act, rest.
 * Below each phase threshold the boss goes untouchable for invulnerableMs, announces the phase and
 * fights harder. The attack list and numbers are data (BOSSES); the choice comes from the battle's rng.
 */
export const boss: Brain = (ctx, s) => {
  const { self, def, dist, dtMs, hero, rng, adds } = ctx;
  const data = BOSSES[self.kind as BossId];
  const mem = memory(self);
  const next = data.phases[mem.phase + 1];
  if (next && s.phase !== "transition" && self.hp <= phaseStart(next.hpBelow, def.maxHp)) {
    mem.phase++;
    mem.attack = null;
    return stand({ ...s, phase: "transition", timerMs: data.invulnerableMs }, { phase: mem.phase + 1, invulnerable: true });
  }
  const phase = data.phases[mem.phase]!;
  const attack = mem.attack ? data.attacks[mem.attack]! : null;
  const countdown = s.timerMs - dtMs;

  switch (s.phase) {
    case "transition":
      return countdown > 0
        ? stand({ ...s, timerMs: countdown }, { invulnerable: true })
        : stand({ ...s, phase: "chase", timerMs: 0 });

    case "recover":
      return stand(countdown > 0 ? { ...s, timerMs: countdown } : { ...s, phase: "chase", timerMs: 0 });

    case "windup":
      return countdown > 0 ? stand({ ...s, timerMs: countdown }) : finishWindup();

    case "act": {
      // Only the charge has an act: it runs along the line it warned about.
      if (!attack) return rest();
      // Once per charge, when the boss's body meets the hero's.
      const reach = def.bodyPx / 2 + BODY_SIZE / 2;
      const hit = !mem.struck && dist <= reach;
      mem.struck ||= hit;
      const dash = {
        move: { x: Math.cos(mem.aim), y: Math.sin(mem.aim) },
        speedMul: attack.speed / def.speed,
        ...(hit && { strike: { reach, damage: attack.damage } }),
      };
      return countdown > 0 ? { state: { ...s, timerMs: countdown }, out: dash } : { ...rest(), out: dash };
    }

    default: {
      mem.attack ??= choose();
      const picked = mem.attack;
      const trigger = MELEE.includes(picked) ? def.attackRange : COMBAT.bossRangePx;
      if (dist > trigger) return { state: s, out: { move: ctx.chase(), speedMul: phase.speedMul } };
      const a = data.attacks[picked]!;
      const windupMs = a.windupMs * phase.windupMul;
      const first = toward(ctx);
      mem.aim = Math.atan2(first.y, first.x);
      mem.struck = false;
      const hazard = hazardsOf(picked, a, self, hero, mem.aim, windupMs, rng);
      return stand({ ...s, phase: "windup", timerMs: windupMs }, hazard.length > 0 ? { hazard } : {});
    }
  }

  function choose(): AttackId {
    const open = phase.attacks.filter((a) => a !== "summon" || adds < data.attacks.summon!.maxAlive);
    const fresh = open.length > 1 ? open.filter((a) => a !== mem.last) : open;
    return fresh[Math.floor(rng() * fresh.length)] ?? phase.attacks[0]!;
  }

  /** Back to walking after the cooldown of the attack just done. */
  function rest(extra: Partial<BrainOut> = {}): ReturnType<Brain> {
    const cooldown = mem.attack ? data.attacks[mem.attack]!.cooldownMs : 0;
    mem.last = mem.attack;
    mem.attack = null;
    return stand({ ...s, phase: "recover", timerMs: cooldown }, extra);
  }

  function finishWindup(): ReturnType<Brain> {
    const a = attack!;
    switch (mem.attack) {
      case "charge":
        return stand({ ...s, phase: "act", timerMs: (a.length / a.speed) * 1000 });
      case "volley":
      case "orbRing": {
        // The shots go where the hero stands now; the warning was the windup.
        const at = toward(ctx);
        const aim = Math.atan2(at.y, at.x);
        const ring = mem.attack === "orbRing";
        const shoot = Array.from({ length: a.count }, (_, i) => ({
          angle: ring ? aim + (i * Math.PI * 2) / a.count : aim + (i - (a.count - 1) / 2) * COMBAT.volleySpreadRad,
          speed: a.speed,
          damage: a.damage,
          model: ring ? ("orb" as const) : (SHOT_MODELS[self.kind] ?? "rock"),
          ...(ring && { startPx: COMBAT.ringStartPx }),
        }));
        return rest({ shoot });
      }
      case "summon":
        return rest({ summon: { kind: a.kind!, count: Math.min(a.count, a.maxAlive - adds) } });
      default:
        return rest();
    }
  }
};
