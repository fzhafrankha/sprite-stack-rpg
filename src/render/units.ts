import Phaser from "phaser";
import { BALANCE } from "../config/balance";
import { FEEL } from "../config/feel";
import { FxManager } from "../fx/FxManager";
import { DamageNumbers, drawBar, OVERLAY_DEPTH } from "../fx/hitFeedback";
import type { Battle, BattleEvent, Enemy, Unit } from "../game/battle";
import { gravePose } from "../game/death";
import { hopHeight } from "../game/hop";
import { resolveHero } from "../game/loadout";
import { clearSpot } from "../game/path";
import { ANGLE_STEPS, angleToStep, bakedSize, walkPose } from "../stack/math";
import { MODELS, type ModelName } from "../stack/models";
import type { App } from "../types/app";
import type { LevelMap } from "../types/level";
import type { HeroStats, Vec } from "../types/shared";

/** A killed enemy still being pictured: no body, no rules. */
interface Corpse {
  enemy: Enemy;
  image: Phaser.GameObjects.Image;
  /** Where the gravestone lands. */
  at: Vec;
  stone: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  landed: boolean;
}

const DEALT_NUMBER = "#ffcd75";
const TAKEN_NUMBER = "#ff5a4f";
const FLASH_COLOR = 0xcfe8ff;
/** The engraved cross faces the camera, which looks along -y. */
const GRAVE_STEP = angleToStep(Math.PI / 2);

/** Pictures of the hero, sword and enemies, with every hit effect. Reads the battle; never changes it. */
export class UnitRenderer {
  /** Set by the scene: a pause must not leave the screen flash tinting the menu. */
  paused = false;
  private readonly stats: HeroStats;
  private readonly fx: FxManager;
  private readonly numbers: DamageNumbers;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly flash: Phaser.GameObjects.Rectangle;
  private readonly hero: Phaser.GameObjects.Image;
  private readonly sword: Phaser.GameObjects.Image;
  private readonly enemies = new Map<number, Phaser.GameObjects.Image>();
  private dying: Corpse[] = [];
  private swing: { aim: number; spin: boolean; leftMs: number } | null = null;
  /** The swing began this frame, so its first frame is shown whole. */
  private swingStarted = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly app: App,
    private readonly battle: Battle,
    private readonly map: LevelMap,
  ) {
    this.stats = resolveHero(app.save, BALANCE);
    this.fx = new FxManager(scene);
    this.numbers = new DamageNumbers(scene);
    this.bars = scene.add.graphics().setDepth(OVERLAY_DEPTH);
    // Wider than the screen, so a shaking camera shows no unlit edge.
    const { width: viewW, height: viewH } = scene.scale;
    this.flash = scene.add
      .rectangle(viewW / 2, viewH / 2, viewW * 1.1, viewH * 1.1, FLASH_COLOR)
      .setScrollFactor(0)
      .setDepth(OVERLAY_DEPTH + 2)
      .setAlpha(0);
    const { x, y } = battle.hero;
    this.hero = this.addModel(this.stats.model, x, y);
    this.sword = this.addModel(this.stats.swordModel, x, y);
  }

  apply(event: BattleEvent): void {
    const { hero } = this.battle;
    const { sfx, save } = this.app;
    switch (event.type) {
      case "spawn": {
        const { enemy } = event;
        this.enemies.set(enemy.id, this.addModel(BALANCE.enemies[enemy.kind].model, enemy.x, enemy.y));
        this.fx.play("poof", enemy.x, enemy.y);
        break;
      }
      case "swing":
      case "skill":
        this.swing = { aim: event.aim, spin: event.type === "skill", leftMs: FEEL.swingMs };
        this.swingStarted = true;
        this.fx.play(event.type === "skill" ? "spin" : "slash", hero.x, hero.y, event.aim);
        sfx.play("swing");
        break;
      case "hit":
        this.fx.play("hit", event.enemy.x, event.enemy.y);
        this.numbers.show(event.amount, event.enemy.x, event.enemy.y, DEALT_NUMBER);
        sfx.play("hit");
        break;
      case "kill": {
        const { enemy } = event;
        const image = this.enemies.get(enemy.id);
        this.enemies.delete(enemy.id);
        if (!image) break;
        // The death itself is not delayed: the enemy is already gone from the fight, only the picture stays.
        const at = clearSpot(this.map, enemy, FEEL.death.halfPx);
        const { w, h, alpha } = FEEL.death.shadow;
        const shadow = this.scene.add.ellipse(at.x, at.y, w, h, 0x000000, alpha).setDepth(-0.5).setScale(0);
        const stone = this.addModel("gravestone", at.x, at.y).setFrame(GRAVE_STEP).setVisible(false);
        this.dying.push({ enemy, image, at, stone, shadow, landed: false });
        break;
      }
      case "hurt":
        this.numbers.show(event.amount, hero.x, hero.y, TAKEN_NUMBER);
        if (save.settings.shake) this.scene.cameras.main.shake(FEEL.shakeMs, FEEL.shakeIntensity);
        sfx.play("hurt");
        break;
      case "won":
        sfx.play("win");
        break;
      case "dead":
        this.fx.play("poof", hero.x, hero.y);
        break;
      // shortcut: shots, hazards and boss phases are not pictured until the combat stream draws them.
      default:
        break;
    }
  }

  /** Advances effects, falling gravestones and numbers. Not called while paused or in a hit stop. */
  update(dtMs: number): void {
    if (this.swing && !this.swingStarted && (this.swing.leftMs -= dtMs) <= 0) this.swing = null;
    this.swingStarted = false;
    // The effects started by an impact below begin at their first frame.
    this.fx.update(dtMs);
    let impact = false;
    this.dying = this.dying.filter((corpse) => {
      const { landed, done } = gravePose(this.battle.sinceHit(corpse.enemy));
      if (landed && !corpse.landed) {
        corpse.landed = impact = true;
        const { x, y } = corpse.at;
        corpse.image.setVisible(false);
        // The strike hits the top of the stone, so it sorts with the stone, not with that height.
        this.fx.play("bolt", x, y - MODELS.gravestone.slices + 1, 0, y + 1);
        this.fx.play("dirt", x, y + FEEL.death.dirtY);
      }
      if (!done) return true;
      for (const object of [corpse.image, corpse.stone, corpse.shadow]) object.destroy();
      return false;
    });
    // Once however many land together: stacked booms would clip.
    if (impact) this.boom();
    this.numbers.update(dtMs);
  }

  /** Every frame, paused or not. Units are drawn where the battle last read their bodies. */
  draw(): void {
    const { battle } = this;
    const { hero } = battle;
    const { x, y } = hero;
    const lift = this.lift(hero);
    const white = this.flashing(hero);
    // A fatal strike still gets its hit stop and flash.
    const shown = battle.phase !== "dead" || battle.hitStopped || white;
    const facing = this.swing?.aim ?? hero.facing;
    this.hero
      .setPosition(x, y - lift)
      .setFrame(this.frame(hero, facing))
      .setDepth(y)
      .setAlpha(battle.dashing ? FEEL.dashAlpha : 1)
      .setVisible(shown);

    let blade = facing + FEEL.swordRestRad;
    if (this.swing) {
      const done = 1 - this.swing.leftMs / FEEL.swingMs;
      blade = this.swing.aim + (this.swing.spin ? done * Math.PI * 2 : (done - 0.5) * FEEL.swingArcRad);
    }
    const side = facing + Math.PI / 2;
    const sx = x + Math.cos(side) * FEEL.handSide + Math.cos(blade) * FEEL.gripOffset;
    const sy = y + Math.sin(side) * FEEL.handSide + Math.sin(blade) * FEEL.gripOffset;
    this.sword
      .setPosition(sx, sy - FEEL.handHeight - lift)
      .setFrame(angleToStep(blade))
      .setDepth(sy > y ? y + 0.1 : y - 0.1)
      .setVisible(shown);
    this.paint(this.hero, white);
    this.paint(this.sword, white);

    const { flash } = this.app.save.settings;
    this.bars.clear();
    for (const enemy of battle.enemies) {
      const image = this.enemies.get(enemy.id);
      if (!image) continue;
      image
        .setPosition(enemy.x, enemy.y - this.lift(enemy))
        .setFrame(this.frame(enemy, enemy.facing))
        .setDepth(enemy.y);
      const def = BALANCE.enemies[enemy.kind];
      if (enemy.hp < def.maxHp) drawBar(this.bars, enemy.x, enemy.y, enemy.hp, battle.chunk(enemy), def.maxHp);
      const winding = battle.phase === "playing" && enemy.brain.phase === "windup";
      const since = def.windupMs - enemy.brain.timerMs;
      // With flashes off the warning stays lit instead of blinking.
      const warn = winding && (!flash || Math.floor(since / FEEL.blinkMs) % 2 === 0);
      // The hit flash wins over the warning: a hit enemy is usually still in its windup.
      this.paint(image, this.flashing(enemy), warn ? FEEL.windupTint : null);
    }
    let glare = 0;
    for (const corpse of this.dying) glare = Math.max(glare, this.drawCorpse(corpse));
    this.flash.setAlpha(flash && !this.paused ? glare * FEEL.death.flashAlpha : 0);
  }

  /** The doomed enemy and the stone coming down on it. Returns the strength of its screen flash. */
  private drawCorpse({ enemy, image, at, stone, shadow }: Corpse): number {
    const since = this.battle.sinceHit(enemy);
    const pose = gravePose(since);
    image
      .setPosition(enemy.x, enemy.y - Math.round(hopHeight(since, FEEL.hopPx, FEEL.hopMs)))
      .setFrame(angleToStep(enemy.facing))
      .setDepth(enemy.y);
    this.paint(image, this.flashing(enemy));
    // Nothing falls until the hit stop is over.
    stone
      .setPosition(at.x, at.y - pose.height)
      .setDepth(at.y + 0.1)
      .setAlpha(pose.alpha)
      .setVisible(since > 0);
    shadow.setScale(pose.shadow).setAlpha(pose.alpha);
    return pose.flash;
  }

  private boom(): void {
    const { sfx, save } = this.app;
    const { shakeMs, shakeIntensity } = FEEL.death;
    // Forced: it must not be swallowed by the weaker shake of a hit on the hero.
    if (save.settings.shake) this.scene.cameras.main.shake(shakeMs, shakeIntensity, true);
    sfx.play("boom");
  }

  private flashing(unit: Unit): boolean {
    return this.app.save.settings.flash && this.battle.sinceHit(unit) < FEEL.hitFlashMs;
  }

  /** Solid white while flashing, otherwise solid `fill`, otherwise the model's own colours. */
  private paint(image: Phaser.GameObjects.Image, white: boolean, fill: number | null = null): void {
    const color = white ? 0xffffff : fill;
    if (color === null) image.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    else image.setTint(color).setTintMode(Phaser.TintModes.FILL);
  }

  /** Standing is pose 0; a walker's pose follows the ground it has covered. */
  private pose(unit: Unit): number {
    return this.battle.walking(unit) ? walkPose(unit.walked, FEEL.walkPosePx) : 0;
  }

  private frame(unit: Unit, facing: number): number {
    return this.pose(unit) * ANGLE_STEPS + angleToStep(facing);
  }

  /** How far above its feet a character is drawn: the hit hop, or the walking bob. */
  private lift(unit: Unit): number {
    const since = this.battle.sinceHit(unit);
    // Whole pixels, and no bob on top of the hop.
    if (since < FEEL.hopMs) return Math.round(hopHeight(since, FEEL.hopPx, FEEL.hopMs));
    // Up while the legs pass each other, down on each step.
    return this.battle.walking(unit) && this.pose(unit) === 0 ? FEEL.bobPx : 0;
  }

  private addModel(name: ModelName, x: number, y: number): Phaser.GameObjects.Image {
    return this.scene.add
      .image(x, y, `${name}-stack`, 0)
      .setOrigin(0.5, bakedSize(MODELS[name]).originY)
      .setDepth(y);
  }
}
