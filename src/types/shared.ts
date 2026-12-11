export interface Vec {
  x: number;
  y: number;
}

export type HeroId = "knight";
export type EnemyId = "grunt";

export interface HeroDef {
  maxHp: number;
  speed: number;
  attackDamage: number;
  attackRange: number;
  attackCooldownMs: number;
  dashSpeed: number;
  dashMs: number;
  dashCooldownMs: number;
  skillDamage: number;
  skillRadius: number;
  skillCooldownMs: number;
}

export interface EnemyDef {
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  windupMs: number;
  cooldownMs: number;
  coins: number;
}

export interface Balance {
  heroes: Record<HeroId, HeroDef>;
  enemies: Record<EnemyId, EnemyDef>;
  potion: { heal: number; maxCarry: number; start: number };
}

export type ControlsMode = "auto" | "always" | "never";

export interface SaveData {
  version: 1;
  coins: number;
  potions: number;
  settings: {
    controls: ControlsMode;
    muted: boolean;
    shake: boolean;
    flash: boolean;
  };
}
