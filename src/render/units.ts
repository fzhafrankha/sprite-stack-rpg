import Phaser from "phaser";
import { BALANCE } from "../config/balance";
import { BOSSES, COMBAT } from "../config/enemies";
import { FEEL, type SwordLook } from "../config/feel";
import { STATUS } from "../config/status";
import { FxManager } from "../fx/FxManager";
import { SkillFx } from "../fx/skillFx";
import { SkillShow } from "../fx/skillShow";
import { DamageNumbers, drawBar, OVERLAY_DEPTH, warnLit } from "../fx/hitFeedback";
import type { Battle, BattleEvent, Enemy, Hazard, Unit } from "../game/battle";
import { gravePose } from "../game/death";
import { hopHeight } from "../game/hop";
import { clearSpot } from "../game/path";
import { DEPTH } from "./depth";
import { ANGLE_STEPS, angleToStep, bakedSize, walkPose } from "../stack/math";
import { MODELS, type ModelName } from "../stack/models";
import type { App } from "../types/app";
import type { LevelMap } from "../types/level";
import type { Vec } from "../types/shared";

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
const BLOCKED_NUMBER = "#a0a0a0";
const TAKEN_NUMBER = "#ff5a4f";
/** Damage over time: the HUD chip names which status it is. */
const TICK_NUMBER = "#d9a0ff";
/** An enemy losing health to burn or poison. */
const AILMENT_NUMBER = "#ff9a5a";
const FLASH_COLOR = 0xcfe8ff;
/** The engraved cross faces the camera, which looks along -y. */
const GRAVE_STEP = angleToStep(Math.PI / 2);

/** Pictures of the hero, sword and enemies, with every hit effect. Reads the battle; never changes it. */
export class UnitRenderer {
  /** Set by the scene: a pause must not leave the screen flash tinting the menu. */
  paused = false;
  private readonly fx: FxManager;
  private readonly numbers: DamageNumbers;
  private readonly skillFx: SkillFx;
  private readonly show: SkillShow;
  /** A skill was cast in this step, so the blows that are not the sword's are its own. */
  private casting = false;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly flash: Phaser.GameObjects.Rectangle;
  private readonly hero: Phaser.GameObjects.Image;
  private readonly sword: Phaser.GameObjects.Image;
  private readonly enemies = new Map<number, Phaser.GameObjects.Image>();
  private readonly shots = new Map<number, { image: Phaser.GameObjects.Image; seen: number }>();
  private readonly warnings: Phaser.GameObjects.Graphics;
  /** Outlines and rings that have to show over the darkness or a skill effect. */
  private readonly above: Phaser.GameObjects.Graphics;
  /** In the dark every warning of harm is drawn above the darkness. */
  private readonly dark: boolean;
  private readonly puddles: Phaser.GameObjects.Image[] = [];
  /** Warned areas on screen, to notice the moment one runs out. */
  private readonly areas = new Map<number, { area: Hazard; seen: number }>();
  private drawn = 0;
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
    this.fx = new FxManager(scene);
    this.numbers = new DamageNumbers(scene);
    this.skillFx = new SkillFx(scene);
    this.show = new SkillShow(scene, this.fx, () => app.save.settings);
    this.bars = scene.add.graphics().setDepth(OVERLAY_DEPTH);
    this.dark = battle.status.env.ambient === "dark";
    // Fills stay under the units even in the dark, or a slam paints its boss solid red.
    this.warnings = scene.add.graphics().setDepth(DEPTH.SHADOW - 0.1);
    this.above = scene.add.graphics().setDepth(DEPTH.TELEGRAPH);
    // The bar outlives a level, so it is cleared on the way in and on the way out.
    app.hud.boss(null);
    scene.events.once("shutdown", () => app.hud.boss(null));
    // Wider than the screen, so a shaking camera shows no unlit edge.
    const { width: viewW, height: viewH } = scene.scale;
    this.flash = scene.add
      .rectangle(viewW / 2, viewH / 2, viewW * 1.1, viewH * 1.1, FLASH_COLOR)
      .setScrollFactor(0)
      .setDepth(OVERLAY_DEPTH + 2)
      .setAlpha(0);
    const { x, y } = battle.hero;
    this.hero = this.addModel(battle.stats.model, x, y);
    this.sword = this.addModel(battle.stats.swordModel, x, y);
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
        if (event.type === "skill") {
          const { skillRadius, skillShieldMs } = this.battle.stats;
          const tier = this.tier();
          this.casting = true;
          this.show.cast(event.skill, tier, hero, event.chain ?? [], skillRadius, skillShieldMs);
          if (event.skill === "frostNova") {
            // The nova is a burst of ice round the hero: the sword does not turn.
            this.skillFx.frostNova(hero, skillRadius);
            sfx.play("frost");
            break;
          }
          if (event.skill === "chainLightning") {
            this.skillFx.chain([{ x: hero.x, y: hero.y }, ...(event.chain ?? [])], tier);
            sfx.play("slam");
            break;
          }
          if (event.skill === "fireRing") {
            if (tier >= FEEL.flamesFrom) this.fireRing();
            sfx.play("slam");
            break;
          }
          if (event.skill === "holyShield") {
            sfx.play("chest");
            break;
          }
        }
        this.swing = { aim: event.aim, spin: event.type === "skill", leftMs: FEEL.swingMs };
        this.swingStarted = true;
        // The spin goes all the way round, so its trail stays level and only mirrors.
        if (event.type === "skill") this.fx.play("spin", hero.x, hero.y, Math.cos(event.aim) < 0 ? Math.PI : 0, hero.y, this.look());
        else this.fx.play("slash", hero.x, hero.y, event.aim, hero.y, this.look());
        sfx.play("swing");
        break;
      case "hit":
        if (event.amount === 0) {
          // A boss between phases shrugs the blow off.
          this.numbers.show(0, event.enemy.x, event.enemy.y, BLOCKED_NUMBER);
          sfx.play("deny");
          break;
        }
        if (event.sword === "double") this.fx.play(this.look().double ?? this.look().hit, event.enemy.x, event.enemy.y);
        else if (event.sword) this.fx.play(this.look().hit, event.enemy.x, event.enemy.y);
        else if (!(this.casting && this.show.impact(event.enemy))) this.fx.play("hit", event.enemy.x, event.enemy.y);
        this.numbers.show(event.amount, event.enemy.x, event.enemy.y, DEALT_NUMBER);
        sfx.play("hit");
        break;
      case "ailment":
        this.numbers.show(event.amount, event.enemy.x, event.enemy.y, AILMENT_NUMBER);
        break;
      case "item":
        if (event.item === "bomb") {
          this.fx.play("slam", hero.x, hero.y);
          this.boom();
          break;
        }
        this.fx.play("chest", hero.x, hero.y);
        sfx.play("buy");
        break;
      case "deny":
        sfx.play("deny");
        break;
      case "kill": {
        const { enemy } = event;
        const image = this.enemies.get(enemy.id);
        this.enemies.delete(enemy.id);
        if (!image) break;
        if (enemy.kind in BOSSES) this.bossFalls(enemy);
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
      case "tick":
        this.numbers.show(event.amount, hero.x, hero.y, TICK_NUMBER);
        break;
      case "won":
        sfx.play("win");
        break;
      case "dead":
        this.fx.play("poof", hero.x, hero.y);
        break;
      case "shoot":
        sfx.play("throw");
        break;
      case "impact":
        this.fx.play("impact", event.at.x, event.at.y);
        break;
      case "bossPhase":
        this.fx.play("phase", event.enemy.x, event.enemy.y);
        if (save.settings.shake) this.scene.cameras.main.shake(FEEL.phaseShake.ms, FEEL.phaseShake.intensity, true);
        sfx.play("roar");
        break;
      // Hazards are drawn from the battle's list every frame; spawns of shots are found there too.
      default:
        break;
    }
  }

  /** Advances effects, falling gravestones and numbers. Not called while paused or in a hit stop. */
  update(dtMs: number): void {
    if (this.swing && !this.swingStarted && (this.swing.leftMs -= dtMs) <= 0) this.swing = null;
    this.swingStarted = false;
    this.casting = false;
    this.show.update(dtMs);
    // The effects started by an impact below begin at their first frame.
    this.fx.update(dtMs);
    this.skillFx.update(dtMs);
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
    // In quicksand the hero is drawn lower, and what would be under the sand is cut off.
    const sunk = Math.round(battle.status.sink * STATUS.quicksand.depthPx);
    this.hero
      .setPosition(x, y - lift + sunk)
      .setFrame(this.frame(hero, facing))
      .setDepth(y)
      .setAlpha(battle.dashing ? FEEL.dashAlpha : 1)
      .setVisible(shown);
    const { width, height, originY } = this.hero;
    if (sunk > 0) this.hero.setCrop(0, 0, width, Math.ceil(originY * height) + STATUS.quicksand.depthPx / 2 - sunk);
    else if (this.hero.isCropped) this.hero.setCrop();

    let blade = facing + FEEL.swordRestRad;
    if (this.swing) {
      const done = 1 - this.swing.leftMs / FEEL.swingMs;
      blade = this.swing.aim + (this.swing.spin ? done * Math.PI * 2 : (done - 0.5) * FEEL.swingArcRad);
    }
    const side = facing + Math.PI / 2;
    const { grip } = this.look();
    const sx = x + Math.cos(side) * FEEL.handSide + Math.cos(blade) * grip;
    const sy = y + Math.sin(side) * FEEL.handSide + Math.sin(blade) * grip;
    this.sword
      .setPosition(sx, sy - FEEL.handHeight - lift + sunk)
      .setFrame(angleToStep(blade))
      .setDepth(sy > y ? y + 0.1 : y - 0.1)
      .setVisible(shown);
    this.paint(this.hero, white);
    this.paint(this.sword, white);

    const { flash } = this.app.save.settings;
    this.bars.clear();
    // Steady rings, never blinking.
    if (shown && battle.shieldLeftMs > 0) {
      const { radius, lift: above, color } = FEEL.shieldRing;
      this.bars.lineStyle(2, color, 0.9).strokeCircle(x, y - above - lift, radius);
    }
    if (shown && battle.tonicLeftMs > 0) {
      const { w, h, color } = FEEL.tonicRing;
      this.bars.lineStyle(1, color, 0.9).strokeEllipse(x, y, w, h);
    }
    const frozen: Vec[] = [];
    for (const enemy of battle.enemies) {
      const image = this.enemies.get(enemy.id);
      if (!image) continue;
      image
        .setPosition(enemy.x, enemy.y - this.lift(enemy))
        .setFrame(this.frame(enemy, enemy.facing))
        .setDepth(enemy.y);
      const def = BALANCE.enemies[enemy.kind];
      if (enemy.hp < def.maxHp) drawBar(this.bars, enemy.x, enemy.y, enemy.hp, battle.chunk(enemy), def.maxHp);
      const held = battle.phase === "playing" ? battle.holdOf(enemy) : null;
      if (held === "frozen") frozen.push(enemy);
      // A held enemy's windup waits, and so does its warning.
      const winding = battle.phase === "playing" && !held && enemy.brain.phase === "windup";
      const warn = winding && warnLit(flash, enemy.brain.timerMs);
      image.setAlpha(enemy.invulnerable ? FEEL.invulnerableAlpha : 1);
      // The hit flash wins over the warning: a hit enemy is usually still in its windup.
      const ailment = battle.ailmentOf(enemy);
      // A boss is too big to fill with one colour: its warning shades it, so it stays recognisable.
      const shade = warn && enemy.kind in BOSSES ? FEEL.windupTint : null;
      const tint = held ? FEEL.holdTint[held] : ailment ? FEEL.ailmentTint[ailment] : null;
      this.paint(image, this.flashing(enemy), warn && !shade ? FEEL.windupTint : null, shade ?? tint);
    }
    this.skillFx.draw(frozen, this.app.save.settings);
    this.show.draw(this.paused);
    this.drawShots();
    this.drawPuddles();
    this.drawWarnings();
    this.drawBossBar();
    let glare = 0;
    for (const corpse of this.dying) glare = Math.max(glare, this.drawCorpse(corpse));
    this.flash.setAlpha(flash && !this.paused ? glare * FEEL.death.flashAlpha : 0);
  }

  /** Stones and orbs in flight; an image lives as long as its projectile does. */
  private drawShots(): void {
    const seen = ++this.drawn;
    for (const shot of this.battle.projectiles) {
      let entry = this.shots.get(shot.id);
      if (!entry) this.shots.set(shot.id, (entry = { image: this.addModel(shot.model, shot.x, shot.y), seen }));
      entry.seen = seen;
      entry.image
        .setPosition(shot.x, shot.y - FEEL.shotLift)
        .setFrame(angleToStep(Math.atan2(shot.vy, shot.vx)))
        .setDepth(this.dark || this.show.covering ? DEPTH.TELEGRAPH : shot.y);
    }
    for (const [id, entry] of this.shots) {
      if (entry.seen === seen) continue;
      entry.image.destroy();
      this.shots.delete(id);
    }
  }

  /** One image per puddle on the ground; at most COMBAT.maxPuddles are ever made. */
  private drawPuddles(): void {
    const { puddles } = this.battle;
    const { alpha, fadeMs } = FEEL.puddle;
    for (let i = 0; i < COMBAT.maxPuddles; i++) {
      const pool = puddles[i];
      if (!pool) {
        this.puddles[i]?.setVisible(false);
        continue;
      }
      // On the ground, under the units: the clear view is far wider than any puddle.
      const image = (this.puddles[i] ??= this.scene.add.image(0, 0, "puddle").setDepth(DEPTH.DECAL + 2));
      image
        .setVisible(true)
        .setPosition(pool.x, pool.y)
        .setDisplaySize(pool.radius * 2, pool.radius * 2)
        .setAlpha(alpha * Math.min(1, pool.leftMs / fadeMs));
    }
  }

  /** A steady ring: every winding enemy wears one in the dark or under a skill effect, which hide its tint; a boss always does. */
  private drawWindups(g: Phaser.GameObjects.Graphics): void {
    if (this.battle.phase !== "playing") return;
    const { color, lineAlpha } = FEEL.windupRing;
    for (const enemy of this.battle.enemies) {
      if (enemy.brain.phase !== "windup" || !(this.dark || this.show.covering || enemy.kind in BOSSES)) continue;
      // A boss's ring is wide enough to show round its sprite from underneath.
      const { bodyPx } = BALANCE.enemies[enemy.kind];
      const width = enemy.kind in BOSSES ? bodyPx * 2 : bodyPx + 6;
      g.lineStyle(1, color, lineAlpha).strokeEllipse(enemy.x, enemy.y, width, width / 2);
    }
  }

  /**
   * Every warned area: an outline, and a fill that grows from nothing to the whole area as the hit
   * comes closer. It never blinks, flash setting or not.
   */
  private drawWarnings(): void {
    const g = this.warnings.clear();
    this.above.clear();
    const edges = this.dark || this.show.covering ? this.above : g;
    this.drawWindups(edges);
    if (this.show.covering) {
      const { w, h, lift, color, alpha } = FEEL.skillShow.backing;
      const { x, y } = this.battle.hero;
      g.fillStyle(color, alpha).fillEllipse(x, y - lift, w, h);
    }
    const { color, baseAlpha, fillAlpha, lineAlpha } = FEEL.hazard;
    const seen = ++this.drawn;
    for (const area of this.battle.hazards) {
      this.areas.set(area.id, { area, seen });
      const grown = Math.min(1, Math.max(0, 1 - area.leftMs / area.delayMs));
      if (area.shape === "circle") {
        g.fillStyle(color, baseAlpha).fillCircle(area.x, area.y, area.radius);
        g.fillStyle(color, fillAlpha).fillCircle(area.x, area.y, area.radius * grown);
        edges.lineStyle(1, color, lineAlpha).strokeCircle(area.x, area.y, area.radius);
        continue;
      }
      // The corners of the strip: the start edge, then the same edge moved along the line.
      const [cos, sin] = [Math.cos(area.angle), Math.sin(area.angle)];
      const [x0, y0, x1, y1] = [area.x - sin * area.radius, area.y + cos * area.radius, area.x + sin * area.radius, area.y - cos * area.radius];
      const strip = (length: number, alpha: number): void => {
        const [dx, dy] = [cos * length, sin * length];
        g.fillStyle(color, alpha).fillTriangle(x0, y0, x1, y1, x1 + dx, y1 + dy).fillTriangle(x0, y0, x0 + dx, y0 + dy, x1 + dx, y1 + dy);
      };
      strip(area.length, baseAlpha);
      strip(area.length * grown, fillAlpha);
      const [dx, dy] = [cos * area.length, sin * area.length];
      edges.lineStyle(1, color, lineAlpha).lineBetween(x0, y0, x1, y1).lineBetween(x1, y1, x1 + dx, y1 + dy);
      edges.lineBetween(x1 + dx, y1 + dy, x0 + dx, y0 + dy).lineBetween(x0 + dx, y0 + dy, x0, y0);
    }
    for (const [id, { area, seen: last }] of this.areas) {
      if (last === seen) continue;
      this.areas.delete(id);
      // One that ran out went off; one cleared by the end of the fight did not.
      // A damage-free strip (the charge) only warned: the boss itself is what lands.
      if (area.leftMs <= 0 && area.damage > 0) {
        this.fx.play("slam", area.x + Math.cos(area.angle) * area.length, area.y + Math.sin(area.angle) * area.length);
        this.app.sfx.play("slam");
      }
    }
  }

  private drawBossBar(): void {
    const boss = this.battle.enemies.find((enemy) => enemy.kind in BOSSES);
    const name = boss ? BOSSES[boss.kind as keyof typeof BOSSES].name : "";
    this.app.hud.boss(boss ? { name, hp: boss.hp, maxHp: BALANCE.enemies[boss.kind].maxHp } : null);
  }

  /** The held sword's look; validated to exist for every sword by the fx tests. */
  private look(): SwordLook {
    return FEEL.swordLooks[this.battle.stats.swordModel] ?? FEEL.swordLooks.sword!;
  }

  /** The bought tier of the hero's skill. */
  private tier(): number {
    return this.app.save.skills[this.battle.stats.id];
  }

  private fireRing(): void {
    const { hero, stats } = this.battle;
    for (let i = 0; i < FEEL.fireRingFlames; i++) {
      const angle = (i / FEEL.fireRingFlames) * Math.PI * 2;
      this.fx.play("flame", hero.x + Math.cos(angle) * stats.skillRadius, hero.y + Math.sin(angle) * stats.skillRadius);
    }
  }

  /** A boss falls bigger than a goblin: the whole screen shakes and its spirit goes up. */
  private bossFalls(enemy: Enemy): void {
    const { sfx, save } = this.app;
    this.fx.play("phase", enemy.x, enemy.y);
    this.fx.play("slam", enemy.x, enemy.y);
    if (save.settings.shake) this.scene.cameras.main.shake(FEEL.bossDeathShake.ms, FEEL.bossDeathShake.intensity, true);
    sfx.play("roar");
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

  /** Solid white while flashing, otherwise solid `fill`, otherwise the model's own colours, shaded by `shade`. */
  private paint(image: Phaser.GameObjects.Image, white: boolean, fill: number | null = null, shade: number | null = null): void {
    const color = white ? 0xffffff : fill;
    if (color === null && shade !== null) image.setTint(shade).setTintMode(Phaser.TintModes.MULTIPLY);
    else if (color === null) image.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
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
