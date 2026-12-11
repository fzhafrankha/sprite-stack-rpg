import Phaser from "phaser";
import type { Sfx } from "../audio/sfx";
import { BALANCE } from "../config/balance";
import { BODY_SIZE, FEEL } from "../config/feel";
import { HIT } from "../config/hit";
import { level01 } from "../data/levels/level01";
import { FxManager } from "../fx/FxManager";
import { DamageNumbers, drawBar, OVERLAY_DEPTH } from "../fx/hitFeedback";
import { Battle, type BattleEvent, type Enemy, type Intent, type Unit } from "../game/battle";
import { END_DELAY_MS, gravePose } from "../game/death";
import { hopHeight } from "../game/hop";
import { resolveHero } from "../game/loadout";
import { parseLevel, TILE_SIZE, type Level } from "../game/level";
import { WaveRunner } from "../game/waves";
import { clearSpot } from "../game/path";
import { isPaused, nextMenu, screenFor } from "../game/pause";
import { clampDelta } from "../game/time";
import type { InputState } from "../input/InputState";
import { nextSetting } from "../save/settings";
import { ANGLE_STEPS, angleToStep, bakedSize, walkPose } from "../stack/math";
import { MODELS, type ModelName } from "../stack/models";
import type { HeroStats, SaveData, Vec } from "../types/shared";
import type { Hud } from "../ui/hud";

/** Everything that outlives one attempt at the level. */
export interface App {
  controls: InputState;
  save: SaveData;
  persist(): void;
  sfx: Sfx;
  hud: Hud;
}

interface View {
  body: Phaser.GameObjects.Zone;
  image: Phaser.GameObjects.Image;
}

interface EnemyView extends View {
  enemy: Enemy;
}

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

const IDLE: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };
const DEALT_NUMBER = "#ffcd75";
const TAKEN_NUMBER = "#ff5a4f";
const FLASH_COLOR = 0xcfe8ff;
/** The engraved cross faces the camera, which looks along -y. */
const GRAVE_STEP = angleToStep(Math.PI / 2);

export class LevelScene extends Phaser.Scene {
  private battle: Battle | null = null;
  private fx!: FxManager;
  private numbers!: DamageNumbers;
  private bars!: Phaser.GameObjects.Graphics;
  private portrait!: MediaQueryList;
  private hero!: View;
  private sword!: Phaser.GameObjects.Image;
  private enemies = new Map<number, EnemyView>();
  private dying: Corpse[] = [];
  private flash!: Phaser.GameObjects.Rectangle;
  private level!: Level;
  private stats!: HeroStats;
  private waves!: WaveRunner;
  private enemyBodies!: Phaser.Physics.Arcade.Group;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private swing: { aim: number; spin: boolean; leftMs: number } | null = null;
  private menuOpen = false;
  private paused = false;

  constructor(private readonly app: App) {
    super("level");
  }

  create(): void {
    // The same instance is reused on restart, so every field starts over here.
    this.enemies = new Map();
    this.dying = [];
    this.swing = null;
    this.menuOpen = false;
    this.paused = false;

    const level = parseLevel(level01);
    this.level = level;
    this.stats = resolveHero(this.app.save, BALANCE);
    this.waves = new WaveRunner(level01.waves);
    const battle = new Battle(level, this.stats, BALANCE, this.app.save.potions);
    this.battle = battle;
    this.fx = new FxManager(this);
    this.numbers = new DamageNumbers(this);
    this.bars = this.add.graphics().setDepth(OVERLAY_DEPTH);
    // Wider than the screen, so a shaking camera shows no unlit edge.
    const { width: viewW, height: viewH } = this.scale;
    this.flash = this.add
      .rectangle(viewW / 2, viewH / 2, viewW * 1.1, viewH * 1.1, FLASH_COLOR)
      .setScrollFactor(0)
      .setDepth(OVERLAY_DEPTH + 2)
      .setAlpha(0);

    const width = level.width * TILE_SIZE;
    const height = level.height * TILE_SIZE;
    this.add.tileSprite(0, 0, width, height, "floor").setOrigin(0, 0).setDepth(-1);
    this.walls = this.physics.add.staticGroup();
    for (let ty = 0; ty < level.height; ty++) {
      for (let tx = 0; tx < level.width; tx++) {
        if (!level.solid(tx, ty)) continue;
        const x = (tx + 0.5) * TILE_SIZE;
        const y = (ty + 0.5) * TILE_SIZE;
        this.addModel("wall", x, y);
        this.walls.add(this.add.zone(x, y, TILE_SIZE, TILE_SIZE));
      }
    }

    const body = this.add.zone(battle.hero.x, battle.hero.y, BODY_SIZE, BODY_SIZE);
    this.physics.add.existing(body);
    this.physics.add.collider(body, this.walls);
    this.hero = { body, image: this.addModel(this.stats.model, battle.hero.x, battle.hero.y) };
    this.sword = this.addModel(this.stats.swordModel, battle.hero.x, battle.hero.y);
    this.enemyBodies = this.physics.add.group();
    this.physics.add.collider(this.enemyBodies, this.walls);
    this.cameras.main.setBounds(0, 0, width, height).startFollow(body, true);

    this.app.controls.reset();
    this.app.hud.onRestart = () => this.scene.restart();
    this.app.hud.onSetting = (key) => {
      const { save, sfx, hud } = this.app;
      save.settings = nextSetting(save.settings, key);
      sfx.muted = save.settings.muted;
      this.app.persist();
      hud.settings(save.settings);
    };
    this.app.hud.settings(this.app.save.settings);

    // The loop stops in a hidden tab, so pausing cannot wait for the next update().
    const sync = (): void => this.syncPause();
    this.portrait = window.matchMedia("(orientation: portrait)");
    document.addEventListener("visibilitychange", sync);
    this.portrait.addEventListener("change", sync);
    this.events.once("shutdown", () => {
      document.removeEventListener("visibilitychange", sync);
      this.portrait.removeEventListener("change", sync);
    });
  }

  override update(_time: number, delta: number): void {
    const battle = this.battle!;
    this.syncPause(this.app.controls.consume("pause"));
    if (!this.paused) this.advance(clampDelta(delta));
    this.draw();
    this.app.hud.set({
      hp: battle.hero.hp,
      chunk: battle.chunk(battle.hero),
      maxHp: this.stats.maxHp,
      potions: battle.hero.potions,
      coins: this.app.save.coins,
      skillReadyIn: battle.skillReadyIn(),
    });
  }

  /** Hook for automated playtests; null until the hero exists. */
  getState(): object | null {
    const battle = this.battle;
    if (!battle) return null;
    // This shape (selfId, players, ground y reported as z) is the external playtest contract.
    return {
      phase: this.paused ? "paused" : battle.phase,
      selfId: "p1",
      players: { p1: { x: battle.hero.x, z: battle.hero.y, connected: true } },
    };
  }

  runSelfTests(): Record<string, { pass: boolean }> {
    const level = parseLevel(level01);
    const battle = new Battle(level, resolveHero(this.app.save, BALANCE), BALANCE, 1);
    const target = battle.spawn("grunt", level.spawns[0]!);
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
      texturesBaked: { pass: Object.values(MODELS).every((m) => this.textures.exists(`${m.key}-stack`)) },
      firstWaveSpawns: { pass: spawned },
      attackDamagesEnemy: { pass: wounded },
      potionCannotRevive: { pass: battle.phase === "dead" && battle.hero.hp === 0 },
    };
  }

  private syncPause(pressed = false): void {
    const portrait = this.portrait.matches;
    const hidden = document.visibilityState === "hidden";
    const phase = this.battle!.phase;
    this.menuOpen = nextMenu(this.menuOpen, { pressed, hidden, portrait, phase });
    const paused = isPaused({ user: this.menuOpen, hidden, portrait });
    if (paused !== this.paused) {
      this.paused = paused;
      this.app.controls.reset();
      if (paused) this.physics.world.pause();
      else this.physics.world.resume();
    }
    const sinceEndMs = this.battle!.sinceEnd();
    this.app.hud.show(screenFor({ portrait, menu: this.menuOpen, phase, sinceEndMs, delayMs: END_DELAY_MS }));
  }

  private advance(dt: number): void {
    const battle = this.battle!;
    const { controls } = this.app;
    // Nothing is read or consumed, so a press made now still counts, and every visual holds.
    if (battle.hitStopped) {
      battle.step(dt, IDLE);
      // The velocities of the hit step move the bodies once the stop is over.
      if (!battle.hitStopped) this.writeBodies();
      return;
    }
    this.readBody(this.hero, battle.hero);
    for (const view of this.enemies.values()) this.readBody(view, view.enemy);

    const events = battle.step(dt, {
      move: controls.move(),
      // consume() first, so a tap shorter than a frame still counts and does not linger.
      attack: controls.consume("attack") || controls.isHeld("attack"),
      skill: controls.consume("skill"),
      dash: controls.consume("dash"),
      potion: controls.consume("potion"),
    });
    if (this.swing && (this.swing.leftMs -= dt) <= 0) this.swing = null;
    for (const event of events) this.apply(event);
    if (battle.phase === "playing") {
      this.waves.next(battle.enemies.length)?.forEach((kind, i) => {
        battle.spawn(kind, this.level.spawns[i % this.level.spawns.length]!);
      });
      if (this.waves.cleared) battle.finish();
    }

    this.writeBodies();
    // The effects started by an impact below begin at their first frame.
    this.fx.update(dt);
    let impact = false;
    this.dying = this.dying.filter((corpse) => {
      const { landed, done } = gravePose(battle.sinceHit(corpse.enemy));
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
    this.numbers.update(dt);
  }

  private apply(event: BattleEvent): void {
    const { hero } = this.battle!;
    const { sfx, save } = this.app;
    switch (event.type) {
      case "spawn": {
        const { enemy } = event;
        const { bodyPx, model } = BALANCE.enemies[enemy.kind];
        const body = this.add.zone(enemy.x, enemy.y, bodyPx, bodyPx);
        this.enemyBodies.add(body);
        this.enemies.set(enemy.id, { enemy, body, image: this.addModel(model, enemy.x, enemy.y) });
        this.fx.play("poof", enemy.x, enemy.y);
        break;
      }
      case "swing":
      case "skill":
        this.swing = { aim: event.aim, spin: event.type === "skill", leftMs: FEEL.swingMs };
        this.fx.play(event.type === "skill" ? "spin" : "slash", hero.x, hero.y, event.aim);
        sfx.play("swing");
        break;
      case "hit": {
        this.fx.play("hit", event.enemy.x, event.enemy.y);
        this.numbers.show(event.amount, event.enemy.x, event.enemy.y, DEALT_NUMBER);
        sfx.play("hit");
        break;
      }
      case "kill": {
        const view = this.enemies.get(event.enemy.id);
        if (view) {
          const { enemy, image } = view;
          view.body.destroy();
          // The death itself is not delayed: the enemy is already gone from the fight, only the picture stays.
          const at = clearSpot(this.level, enemy, FEEL.death.halfPx);
          const { w, h, alpha } = FEEL.death.shadow;
          const shadow = this.add.ellipse(at.x, at.y, w, h, 0x000000, alpha).setDepth(-0.5).setScale(0);
          const stone = this.addModel("gravestone", at.x, at.y).setFrame(GRAVE_STEP).setVisible(false);
          this.dying.push({ enemy, image, at, stone, shadow, landed: false });
        }
        this.enemies.delete(event.enemy.id);
        // Saved at once, so coins survive a retry, a death or a reload.
        // shortcut: potion use is not saved until a shop can restock it.
        save.coins += event.coins;
        this.app.persist();
        break;
      }
      case "hurt":
        this.numbers.show(event.amount, hero.x, hero.y, TAKEN_NUMBER);
        if (save.settings.shake) this.cameras.main.shake(FEEL.shakeMs, FEEL.shakeIntensity);
        sfx.play("hurt");
        break;
      case "won":
        sfx.play("win");
        break;
      case "dead":
        this.fx.play("poof", hero.x, hero.y);
        break;
    }
  }

  private draw(): void {
    const battle = this.battle!;
    const { hero } = battle;
    const { x, y } = (this.hero.body.body as Phaser.Physics.Arcade.Body).center;
    const lift = this.lift(hero);
    const white = this.flashing(hero);
    // A fatal strike still gets its hit stop and flash.
    const shown = battle.phase !== "dead" || battle.hitStopped || white;
    const facing = this.swing?.aim ?? hero.facing;
    this.hero.image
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
    this.paint(this.hero.image, white);
    this.paint(this.sword, white);

    const { flash } = this.app.save.settings;
    this.bars.clear();
    for (const { enemy, body, image } of this.enemies.values()) {
      const at = (body.body as Phaser.Physics.Arcade.Body).center;
      image
        .setPosition(at.x, at.y - this.lift(enemy))
        .setFrame(this.frame(enemy, enemy.facing))
        .setDepth(at.y);
      const { maxHp } = BALANCE.enemies[enemy.kind];
      if (enemy.hp < maxHp) drawBar(this.bars, at.x, at.y, enemy.hp, battle.chunk(enemy), maxHp);
      const winding = battle.phase === "playing" && enemy.brain.phase === "windup";
      const since = BALANCE.enemies[enemy.kind].windupMs - enemy.brain.timerMs;
      // With flashes off the warning stays lit instead of blinking.
      const warn = winding && (!flash || Math.floor(since / FEEL.blinkMs) % 2 === 0);
      // The hit flash wins over the warning: a hit enemy is usually still in its windup.
      this.paint(image, this.flashing(enemy), warn ? FEEL.windupTint : null);
    }
    let glare = 0;
    for (const corpse of this.dying) glare = Math.max(glare, this.drawCorpse(corpse));
    // A pause inside the flash must not leave the screen tinted behind the menu.
    this.flash.setAlpha(flash && !this.paused ? glare * FEEL.death.flashAlpha : 0);
  }

  /** The doomed enemy and the stone coming down on it. Returns the strength of its screen flash. */
  private drawCorpse({ enemy, image, at, stone, shadow }: Corpse): number {
    const since = this.battle!.sinceHit(enemy);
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
    if (save.settings.shake) this.cameras.main.shake(shakeMs, shakeIntensity, true);
    sfx.play("boom");
  }

  private flashing(unit: Unit): boolean {
    return this.app.save.settings.flash && this.battle!.sinceHit(unit) < FEEL.hitFlashMs;
  }

  /** Solid white while flashing, otherwise solid `fill`, otherwise the model's own colours. */
  private paint(image: Phaser.GameObjects.Image, white: boolean, fill: number | null = null): void {
    const color = white ? 0xffffff : fill;
    if (color === null) image.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    else image.setTint(color).setTintMode(Phaser.TintModes.FILL);
  }

  /** Standing is pose 0; a walker's pose follows the ground it has covered. */
  private pose(unit: Unit): number {
    return this.battle!.walking(unit) ? walkPose(unit.walked, FEEL.walkPosePx) : 0;
  }

  private frame(unit: Unit, facing: number): number {
    return this.pose(unit) * ANGLE_STEPS + angleToStep(facing);
  }

  /** How far above its feet a character is drawn: the hit hop, or the walking bob. */
  private lift(unit: Unit): number {
    const since = this.battle!.sinceHit(unit);
    // Whole pixels, and no bob on top of the hop.
    if (since < FEEL.hopMs) return Math.round(hopHeight(since, FEEL.hopPx, FEEL.hopMs));
    // Up while the legs pass each other, down on each step.
    return this.battle!.walking(unit) && this.pose(unit) === 0 ? FEEL.bobPx : 0;
  }

  private readBody(view: View, unit: Unit): void {
    const { center } = view.body.body as Phaser.Physics.Arcade.Body;
    unit.x = center.x;
    unit.y = center.y;
  }

  /** Bodies stand still during a hit stop. */
  private writeBodies(): void {
    const hold = this.battle!.hitStopped;
    const write = ({ body }: View, unit: Unit): void => {
      (body.body as Phaser.Physics.Arcade.Body).setVelocity(hold ? 0 : unit.vx, hold ? 0 : unit.vy);
    };
    write(this.hero, this.battle!.hero);
    for (const view of this.enemies.values()) write(view, view.enemy);
  }

  private addModel(name: ModelName, x: number, y: number): Phaser.GameObjects.Image {
    return this.add
      .image(x, y, `${name}-stack`, 0)
      .setOrigin(0.5, bakedSize(MODELS[name]).originY)
      .setDepth(y);
  }
}
