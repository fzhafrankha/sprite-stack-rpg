import { BALANCE } from "../config/balance";
import { HIT } from "../config/hit";
import type { LevelMap } from "../types/level";
import type { SaveData } from "../types/shared";
import { Battle, type Intent } from "./battle";
import { resolveHero } from "./loadout";

const IDLE: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };

/** Rule checks run inside the page by automated playtests, on a throwaway battle. */
export function battleSelfTests(map: LevelMap, save: SaveData): Record<string, { pass: boolean }> {
  const battle = new Battle(map, resolveHero(save, BALANCE), BALANCE, 1);
  const target = battle.spawn("grunt", map.start);
  const spawned = battle.step(16, IDLE).some((e) => e.type === "spawn");
  const fullHp = target.hp;
  Object.assign(target, { x: battle.hero.x + 20, y: battle.hero.y });
  battle.step(16, { ...IDLE, attack: true });
  const wounded = target.hp < fullHp;
  battle.step(HIT.stopMs, IDLE); // runs out the hit stop
  battle.hero.hp = 0;
  battle.step(16, IDLE);
  battle.step(16, { ...IDLE, potion: true });
  return {
    firstWaveSpawns: { pass: spawned },
    attackDamagesEnemy: { pass: wounded },
    potionCannotRevive: { pass: battle.phase === "dead" && battle.hero.hp === 0 },
  };
}
