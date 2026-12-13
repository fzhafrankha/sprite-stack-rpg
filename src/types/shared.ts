import type { ModelName } from "../stack/models";
import type { LevelId } from "./level";
import type { StatusId } from "./status";

export interface Vec {
  x: number;
  y: number;
}

export type HeroId = "knight" | "warden" | "flameDancer" | "paladin" | "stormCaller";
export type EnemyId =
  | "grunt"
  | "slinger"
  | "brute"
  | "runner"
  | "goblinKing"
  | "frostImp"
  | "iceShaman"
  | "yeti"
  | "snowWolf"
  | "frostGiant"
  | "sandRaider"
  | "scorpion"
  | "dustMage"
  | "mummy"
  | "sandTyrant"
  | "skeleton"
  | "ghoul"
  | "boneArcher"
  | "bloatedCorpse"
  | "boneLich"
  | "monsterLord";
/** Enemies with a BOSSES entry; their behaviour is "boss" and their attacks are data. */
export type BossId = "goblinKing" | "frostGiant" | "sandTyrant" | "boneLich" | "monsterLord";
export type Behavior = "melee" | "ranged" | "slam" | "lunge" | "boss";
export type SwordId = "iron" | "thorn" | "kingsbane" | "ember" | "frost" | "venom";
export type SkillId = "spinSlash" | "frostNova" | "fireRing" | "holyShield" | "chainLightning";
/** Armors worn instead of the tiered armor, each resisting one biome's status. */
export type ArmorId = "coldArmor" | "poisonArmor" | "fireArmor";
/** Consumables: bought in numbers, one kind sits in the item slot and the Item action uses it. */
export type ItemId = "antidote" | "hotDrink" | "bomb" | "tonic";
export type AccessoryId = "swiftBoots" | "coinRing" | "iceCleats" | "warmCharm" | "lifeAmulet";
/** The statuses gear can resist; slow is not one of them. */
export type ResistId = Exclude<StatusId, "slow" | "dark" | "root">;
/** What a sword's hit leaves on an enemy, for `ms`. */
export interface SwordEffect {
  status: Exclude<StatusId, "cold" | "heat" | "dark" | "root">;
  ms: number;
}
/** Upgrade level of a sword, armor or skill; 0 is the base. */
export type Tier = 0 | 1 | 2 | 3;

/** A hero before the sword, armor and skill upgrades are added. */
export interface HeroDef {
  maxHp: number;
  speed: number;
  attackRange: number;
  attackCooldownMs: number;
  dashSpeed: number;
  dashMs: number;
  dashCooldownMs: number;
  skill: SkillId;
  model: ModelName;
}

/** Fields a behaviour does not use are 0. */
export interface EnemyDef {
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  windupMs: number;
  cooldownMs: number;
  coins: number;
  behavior: Behavior;
  model: ModelName;
  /** Side of the square physics body at the feet. */
  bodyPx: number;
  /** Share of the normal knockback it takes; 0 stands firm. */
  knockbackMul: number;
  keepAwayPx: number;
  projectileSpeed: number;
  aoeRadius: number;
  lungeSpeed: number;
  /** How long its slam leaves a poison puddle on the ground; 0 leaves none. */
  puddleMs: number;
  /** A status its hits put on the hero (the ice shaman's shard slows). */
  inflicts?: StatusId;
}

/** A hero with the save's sword, armor and skill tier applied: what a battle uses. */
export interface HeroStats extends HeroDef {
  id: HeroId;
  attackDamage: number;
  swordModel: ModelName;
  skillDamage: number;
  skillRadius: number;
  /** How long the skill freezes or stuns what it hits; 0 holds nothing. */
  skillHoldMs: number;
  /** Chain lightning: how many more enemies it jumps to, and how far each jump reaches. */
  skillJumps: number;
  skillJumpRange: number;
  skillCooldownMs: number;
  /** Slow put on enemies by the skill; slowMs 0 means none. */
  slowMs: number;
  slowMul: number;
  /** Every hit on the hero is multiplied by this (armor, assist mode). */
  damageTakenMul: number;
  /** Put on an enemy by each sword hit; null for a plain sword. */
  onHit: SwordEffect | null;
  /** Sword blows: knockback share (1 normal), every n-th strikes twice (0 never), damage share on a boss. */
  knockbackMul: number;
  doubleEvery: number;
  bossMul: number;
  /** Skill extras, 0 when the skill has none: burn left on enemies, HP healed, time the hero blocks every hit. */
  skillBurnMs: number;
  skillHeal: number;
  skillShieldMs: number;
  /** Share of each status's effect the hero still suffers (armor, warm charm); 1 is no resistance. */
  resist: Record<ResistId, number>;
  /** Kill and chest coins are multiplied by this (coin ring). */
  coinMul: number;
  /** Multiplies ice's slide; 0 never slips (ice cleats). */
  slideMul: number;
}

export interface Balance {
  heroes: Record<HeroId, HeroDef>;
  enemies: Record<EnemyId, EnemyDef>;
  potion: { heal: number; maxCarry: number; start: number };
}

export type ControlsMode = "auto" | "always" | "never";

export interface Settings {
  controls: ControlsMode;
  muted: boolean;
  music: boolean;
  shake: boolean;
  flash: boolean;
  reducedMotion: boolean;
  textScale: 100 | 125 | 150;
  /** Assist mode: the hero takes less damage. */
  assist: boolean;
}

export interface SaveData {
  version: 2;
  coins: number;
  potions: number;
  hero: HeroId;
  heroes: HeroId[];
  sword: SwordId;
  swords: Partial<Record<SwordId, Tier>>;
  /** Tier of the tiered armor line; worn unless wornArmor names another. */
  armor: Tier;
  armors: ArmorId[];
  /** null wears the tiered armor. */
  wornArmor: ArmorId | null;
  /** How many of each consumable the hero carries. */
  items: Partial<Record<ItemId, number>>;
  /** The consumable in the item slot. */
  item: ItemId | null;
  accessories: AccessoryId[];
  accessory: AccessoryId | null;
  skills: Record<HeroId, Tier>;
  settings: Settings;
  progress: {
    /** How many levels are open from the start of LEVELS, 1..LEVELS.length. */
    unlocked: number;
    cleared: LevelId[];
    /** Chest indexes already opened, per level. */
    chests: Partial<Record<LevelId, number[]>>;
    finished: boolean;
  };
}
