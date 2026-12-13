import Phaser from "phaser";
import { BALANCE } from "../config/balance";
import { BOSSES } from "../config/enemies";
import { chestCoinsAt } from "../config/shop";
import { biomeOf, LEVELS } from "../data/levels";
import { next } from "../flow/flow";
import { Battle, type BattleEvent, type Enemy, type Intent } from "../game/battle";
import { END_DELAY_MS } from "../game/death";
import { parseLevel } from "../game/levelMap";
import { resolveHero } from "../game/loadout";
import { isPaused, nextMenu, pauseReasons, screenFor, watchPause } from "../game/pause";
import { LevelRun, type RunEvent } from "../game/run";
import { NAMES } from "../game/shop";
import { stormAt, type Gust } from "../game/storm";
import { clampDelta } from "../game/time";
import { createDarkness, type Darkness } from "../fx/darkness";
import { createHands, type Hands } from "../fx/hands";
import { createWeather, type Weather } from "../fx/weather";
import { LevelCamera } from "../render/camera";
import { buildLayers, type LevelLayers } from "../render/levelLayers";
import { ObjectiveMarker, objectiveText } from "../render/objective";
import { UnitRenderer } from "../render/units";
import { drawZones } from "../render/zones";
import type { App } from "../types/app";
import type { Screen, TrackId } from "../types/flow";
import type { LevelMap } from "../types/level";
import type { BossId, EnemyId, HeroStats } from "../types/shared";
import { LevelBodies } from "./levelBodies";

const isBoss = (kind: EnemyId): boolean => kind in BOSSES;

const IDLE: Intent = { move: { x: 0, y: 0 }, attack: false, skill: false, dash: false, potion: false };

/** One level: physics bodies, input, pause and the end of the run. Rules live in Battle and LevelRun. */
export class LevelScene extends Phaser.Scene {
  private battle: Battle | null = null;
  private index = 0;
  private map!: LevelMap;
  private stats!: HeroStats;
  private run!: LevelRun;
  private units!: UnitRenderer;
  private layers!: LevelLayers;
  private weather!: Weather;
  private darkness: Darkness | null = null;
  private hands!: Hands;
  private marker!: ObjectiveMarker;
  private camera!: LevelCamera;
  private lineKey = -1;
  private line = "";
  private gust: Gust["phase"] = "calm";
  private bodies!: LevelBodies;
  private menuOpen = false;
  private paused = false;
  private left = false;
  /** Test mode; kept across levels, the scene instance is reused. */
  god = false;

  constructor(private readonly app: App) {
    super("level");
  }

  init(data: { level: number }): void {
    this.index = data.level;
  }

  create(): void {
    // The same instance is reused on restart, so every field starts over here.
    this.menuOpen = this.paused = this.left = false;
    this.lineKey = -1;
    this.gust = "calm";
    const { save, hud, controls } = this.app;
    const def = LEVELS[this.index]!;
    this.map = parseLevel(def);
    this.stats = resolveHero(save, BALANCE);
    // Props are solid for the bodies, so enemies steer round them too.
    const props = new Set(def.props.map(({ tx, ty }) => ty * this.map.width + tx));
    const grid = {
      width: this.map.width,
      height: this.map.height,
      start: this.map.start,
      solid: (tx: number, ty: number): boolean => this.map.solid(tx, ty) || props.has(ty * this.map.width + tx),
    };
    const biome = biomeOf(def.biome);
    const env = { ambient: biome.ambient, zones: def.zones ?? [], relief: biome.relief, storm: biome.weather === "sandstorm" };
    const slot = save.item && { id: save.item, count: save.items[save.item] ?? 0 };
    const battle = (this.battle = new Battle(grid, this.stats, BALANCE, save.potions, undefined, env, slot));
    battle.god = this.god;
    const chestCoins = chestCoinsAt(this.index, def.biome);
    this.run = new LevelRun(this.map, battle, save.progress.chests[def.id] ?? [], chestCoins);
    this.layers = buildLayers(this, this.map, save.progress.chests[def.id] ?? []);
    drawZones(this, this.map);
    this.weather = createWeather(this, biome.weather, () => save.settings);
    this.darkness = env.ambient === "dark" ? createDarkness(this, env.zones) : null;
    this.hands = createHands(this, env.zones);
    this.units = new UnitRenderer(this, this.app, battle, this.map);
    this.marker = new ObjectiveMarker(this, () => save.settings.reducedMotion);
    this.bodies = new LevelBodies(this, this.map, battle);
    this.camera = new LevelCamera(this.cameras.main, this.map, () => save.settings.reducedMotion);
    this.app.music.play(this.trackFor(false));
    controls.reset();
    hud.visible(true);
    hud.onRestart = () => {
      this.saveProgress();
      this.scene.restart({ level: this.index });
    };
    hud.onQuit = () => this.leave({ kind: "map" });
    // The loop stops in a hidden tab, so pausing cannot wait for the next update().
    const unwatch = watchPause(() => this.syncPause());
    this.events.once("shutdown", () => {
      this.battle = null;
      hud.show("none");
      hud.objective("");
      hud.boss(null);
      hud.status([]);
      this.weather.destroy();
      unwatch();
    });
  }

  override update(_time: number, delta: number): void {
    const battle = this.battle!;
    this.syncPause(this.app.controls.consume("pause"));
    if (!this.paused) this.advance(clampDelta(delta));
    this.units.paused = this.paused;
    this.units.draw();
    const dt = this.paused ? 0 : clampDelta(delta);
    this.camera.update(battle.hero, this.run.locked, dt);
    this.layers.update(battle.hero);
    // Weather freezes with the fight during hit stop.
    this.weather.update(battle.hitStopped ? 0 : dt, battle.status.clockMs);
    this.darkness?.update(battle.hero, battle.status.darkness);
    this.hands.update(battle.status.clockMs, battle.hero, battle.status.rooted, battle.phase === "playing");
    this.warnOfGust();
    this.marker.update(this.run.objective(), this.cameras.main, dt);
    this.showObjective();
    const { hero } = battle;
    const { maxHp } = this.stats;
    const [chunk, skillReadyIn, coins] = [battle.chunk(hero), battle.skillReadyIn(), this.app.save.coins];
    const item = battle.item && { name: NAMES.item[battle.item], count: hero.items };
    const { shieldLeftMs: shieldMs, tonicLeftMs: tonicMs } = battle;
    const warmMs = battle.status.warmLeftMs;
    this.app.hud.set({ hp: hero.hp, chunk, maxHp, potions: hero.potions, coins, skillReadyIn, item, shieldMs, tonicMs, warmMs });
    this.app.hud.status(battle.statusViews());
    if (!this.left && battle.phase !== "playing" && battle.sinceEnd() >= END_DELAY_MS) this.end();
  }

  /** A sound as each sandstorm warning starts. The battle clock holds in pause and hit stop, so it plays once. */
  private warnOfGust(): void {
    const { status, phase } = this.battle!;
    if (!status.env.storm || phase !== "playing") return;
    const gust = stormAt(status.clockMs).phase;
    if (gust === "warn" && this.gust !== "warn") this.app.sfx.play("gust");
    this.gust = gust;
  }

  /** Hook for automated playtests; null outside a level. */
  getState(): object | null {
    const battle = this.battle;
    if (!battle) return null;
    // This shape (selfId, players, ground y reported as z) is the external playtest contract.
    const p1 = { x: battle.hero.x, z: battle.hero.y, connected: true };
    return { phase: this.paused ? "paused" : battle.phase, selfId: "p1", players: { p1 } };
  }

  /** Test mode. These act on the running level and do nothing outside one. */
  setGod(on: boolean): void {
    this.god = on;
    if (this.battle) this.battle.god = on;
  }
  testHeal(): void {
    if (this.battle?.phase === "playing") this.battle.hero.hp = this.stats.maxHp;
  }
  testClearArena(): void {
    if (this.battle) this.run.clearArena();
  }
  /** Takes the save's potions and items, so the next save from this level does not undo a grant. */
  testRestock(): void {
    const { battle } = this;
    if (!battle) return;
    battle.hero.potions = this.app.save.potions;
    if (battle.item) battle.hero.items = this.app.save.items[battle.item] ?? 0;
  }

  /** Development and test mode: win as if the shrine was reached. */
  devWin(): void {
    this.battle?.finish();
  }
  /** Development only: move the hero to a pixel position. */
  devTeleport(x: number, y: number): void {
    if (this.battle) this.bodies.teleport(x, y);
  }

  private syncPause(pressed = false): void {
    const { portrait, hidden } = pauseReasons();
    const { phase } = this.battle!;
    this.menuOpen = nextMenu(this.menuOpen, { pressed, hidden, portrait, phase });
    const paused = isPaused({ user: this.menuOpen, hidden, portrait });
    if (paused !== this.paused) {
      this.paused = paused;
      this.app.controls.reset();
      if (paused) this.physics.world.pause();
      else {
        this.physics.world.resume();
        // The pause menu can switch assist mode.
        this.battle!.damageTakenMul = resolveHero(this.app.save, BALANCE).damageTakenMul;
      }
    }
    // The end of a level is the router's screen, so only rotate and pause are shown here.
    const screen = screenFor({ portrait, menu: this.menuOpen, phase: "playing", sinceEndMs: 0, delayMs: 0 });
    this.app.hud.show(screen === "rotate" || screen === "pause" ? screen : "none");
  }

  private advance(dt: number): void {
    const battle = this.battle!;
    const { controls } = this.app;
    // Nothing is read or consumed, so a press made now still counts, and every visual holds.
    if (battle.hitStopped) {
      battle.step(dt, IDLE);
      // The velocities of the hit step move the bodies once the stop is over.
      if (!battle.hitStopped) this.bodies.write();
      return;
    }
    this.bodies.read();
    const events = this.run.step(dt, {
      move: controls.move(),
      // consume() first, so a tap shorter than a frame still counts and does not linger.
      attack: controls.consume("attack") || controls.isHeld("attack"),
      ...{ skill: controls.consume("skill"), dash: controls.consume("dash"), potion: controls.consume("potion") },
      item: controls.consume("item"),
    });
    for (const event of events) this.apply(event);
    this.bodies.write();
    this.units.update(dt);
    this.layers.step(dt);
  }

  private apply(event: RunEvent): void {
    const { save, sfx } = this.app;
    switch (event.type) {
      case "spawn":
        this.bodies.spawn(event.enemy);
        break;
      case "kill":
        this.bodies.kill(event.enemy);
        // Saved at once, so coins survive a retry, a death or a reload.
        save.coins += event.coins;
        this.saveProgress();
        break;
      case "lock":
      case "unlock":
        this.bodies.syncGates();
        sfx.play("gate");
        this.app.music.play(this.trackFor(event.type === "lock" && this.isBossArena(event.arena)));
        return;
      case "chest": {
        const opened = (save.progress.chests[this.map.def.id] ??= []);
        if (!opened.includes(event.index)) opened.push(event.index);
        save.coins += event.coins;
        this.app.persist();
        if (event.fresh) {
          this.layers.chestOpened(event.index);
          sfx.play("chest");
        }
        return;
      }
      case "item":
        // A used item is gone at once, even if the tab closes before the level ends.
        this.saveProgress();
        break;
      case "goal":
      case "wave":
        if (event.type === "goal") sfx.play("goal");
        return;
    }
    this.units.apply(event satisfies BattleEvent);
  }

  /** Leaves for the results or death screen, once the end delay has passed. */
  private end(): void {
    const { progress } = this.app.save;
    const won = this.battle!.phase === "won";
    const firstClear = won && !progress.cleared.includes(this.map.def.id);
    if (firstClear) progress.cleared.push(this.map.def.id);
    if (won) progress.unlocked = Math.min(LEVELS.length, Math.max(progress.unlocked, this.index + 2));
    this.saveProgress();
    const result = { ...this.run.result, firstClear };
    this.leave(next({ kind: "level", level: this.index }, won ? { type: "won", result } : { type: "died", result }, this.app.save));
  }

  private leave(screen: Screen): void {
    if (this.left) return;
    this.left = true;
    this.saveProgress();
    this.app.go(screen);
  }

  /** Coins are added where they are earned; potions and items are whatever the hero has left. */
  private saveProgress(): void {
    const { save } = this.app;
    save.potions = this.battle?.hero.potions ?? save.potions;
    if (this.battle?.item) save.items[this.battle.item] = this.battle.hero.items;
    this.app.persist();
  }

  private isBossArena(arena: number): boolean {
    return this.map.arenas[arena]!.waves.some((wave) => wave.some(({ enemy }) => isBoss(enemy)));
  }

  /** Music for the level; the boss track plays while a boss arena is locked. */
  private trackFor(boss: boolean): TrackId {
    return boss ? "boss" : biomeOf(this.map.def.biome).track;
  }

  /** The objective line and, while a boss stands, its health bar. */
  private showObjective(): void {
    const { hud } = this.app;
    hud.objective(this.objectiveLine(this.run.locked !== null, this.run.cleared));
    let boss: Enemy | null = null;
    for (const e of this.battle!.enemies) if (isBoss(e.kind)) boss = e;
    hud.boss(boss ? { name: BOSSES[boss.kind as BossId].name, hp: boss.hp, maxHp: BALANCE.enemies[boss.kind].maxHp } : null);
  }

  /** The text only changes with the lock and the arenas cleared, so it is not rebuilt every frame. */
  private objectiveLine(locked: boolean, cleared: boolean): string {
    const key = (locked ? 1 : 0) + (cleared ? 2 : 0);
    if (key !== this.lineKey) {
      this.lineKey = key;
      this.line = objectiveText({ locked, cleared, goal: biomeOf(this.map.def.biome).objective });
    }
    return this.line;
  }
}
