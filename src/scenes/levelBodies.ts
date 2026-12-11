import Phaser from "phaser";
import { BALANCE } from "../config/balance";
import { BODY_SIZE } from "../config/feel";
import type { Battle, Enemy, Unit } from "../game/battle";
import { isWalkableChar, TILE_SIZE } from "../game/levelMap";
import type { LevelMap } from "../types/level";

type Body = Phaser.Physics.Arcade.Body;
type Zone = Phaser.GameObjects.Zone;

/** The physics side of a level: walls, gates and one body per unit. The battle reads positions from here. */
export class LevelBodies {
  readonly hero: Zone;
  private readonly enemies = new Map<number, Zone>();
  private readonly enemyGroup: Phaser.Physics.Arcade.Group;
  private readonly gates: { zone: Zone; tx: number; ty: number }[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: LevelMap,
    private readonly battle: Battle,
  ) {
    const walls = scene.physics.add.staticGroup();
    const open = (tx: number, ty: number): boolean => isWalkableChar(map.tile(tx, ty));
    // Only solid tiles beside open ground can be touched; gates get a body that follows their lock.
    const edge = (tx: number, ty: number): boolean =>
      !open(tx, ty) && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => open(tx + dx, ty + dy)));
    for (let ty = -1; ty <= map.height; ty++) {
      for (let tx = -1; tx <= map.width; tx++) {
        const gate = "Dd".includes(map.tile(tx, ty));
        if (!gate && !edge(tx, ty)) continue;
        const zone = scene.add.zone((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        walls.add(zone);
        if (gate) this.gates.push({ zone, tx, ty });
      }
    }
    this.syncGates();
    const { x, y } = battle.hero;
    this.hero = scene.add.zone(x, y, BODY_SIZE, BODY_SIZE);
    scene.physics.add.existing(this.hero);
    scene.physics.add.collider(this.hero, walls);
    this.enemyGroup = scene.physics.add.group();
    scene.physics.add.collider(this.enemyGroup, walls);
  }

  /** Gate bodies follow map.solid(), after a lock or unlock. */
  syncGates(): void {
    for (const { zone, tx, ty } of this.gates) (zone.body as Phaser.Physics.Arcade.StaticBody).enable = this.map.solid(tx, ty);
  }

  spawn(enemy: Enemy): void {
    const { bodyPx } = BALANCE.enemies[enemy.kind];
    const zone = this.scene.add.zone(enemy.x, enemy.y, bodyPx, bodyPx);
    this.enemyGroup.add(zone);
    this.enemies.set(enemy.id, zone);
  }

  kill(enemy: Enemy): void {
    this.enemies.get(enemy.id)?.destroy();
    this.enemies.delete(enemy.id);
  }

  /** Copies where physics moved every body into the battle. */
  read(): void {
    const at = (zone: Zone | undefined, unit: Unit): void => {
      if (!zone) return;
      const { center } = zone.body as Body;
      unit.x = center.x;
      unit.y = center.y;
    };
    at(this.hero, this.battle.hero);
    for (const enemy of this.battle.enemies) at(this.enemies.get(enemy.id), enemy);
  }

  /** Gives every body the battle's velocity; they stand still during a hit stop. */
  write(): void {
    const hold = this.battle.hitStopped;
    const set = (zone: Zone | undefined, unit: Unit): void => {
      (zone?.body as Body | undefined)?.setVelocity(hold ? 0 : unit.vx, hold ? 0 : unit.vy);
    };
    set(this.hero, this.battle.hero);
    for (const enemy of this.battle.enemies) set(this.enemies.get(enemy.id), enemy);
  }

  teleport(x: number, y: number): void {
    (this.hero.body as Body).reset(x, y);
    Object.assign(this.battle.hero, { x, y, from: { x, y } });
  }
}
