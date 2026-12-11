import Phaser from "phaser";
import { BALANCE } from "../config/balance";
import { ECONOMY } from "../config/shop";
import { LEVELS } from "../data/levels";
import { next } from "../flow/flow";
import { Battle, type BattleEvent, type Intent } from "../game/battle";
import { END_DELAY_MS } from "../game/death";
import { parseLevel, TILE_SIZE } from "../game/levelMap";
import { resolveHero } from "../game/loadout";
import { isPaused, nextMenu, pauseReasons, screenFor, watchPause } from "../game/pause";
import { LevelRun, type RunEvent } from "../game/run";
import { clampDelta } from "../game/time";
import { buildLayers, type LevelLayers } from "../render/levelLayers";
import { ObjectiveMarker } from "../render/objective";
import { UnitRenderer } from "../render/units";
import type { App } from "../types/app";
import type { Screen } from "../types/flow";
import type { LevelMap } from "../types/level";
import type { HeroStats } from "../types/shared";
import { LevelBodies } from "./levelBodies";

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
  private marker!: ObjectiveMarker;
  private bodies!: LevelBodies;
  private menuOpen = false;
  private paused = false;
  private left = false;

  constructor(private readonly app: App) {
    super("level");
  }

  init(data: { level: number }): void {
    this.index = data.level;
  }

  create(): void {
    // The same instance is reused on restart, so every field starts over here.
    this.menuOpen = this.paused = this.left = false;
    const { save, hud, controls } = this.app;
    const def = LEVELS[this.index]!;
    this.map = parseLevel(def);
    this.stats = resolveHero(save, BALANCE);
    const battle = (this.battle = new Battle(this.map, this.stats, BALANCE, save.potions));
    const chestCoins = ECONOMY.chestCoins + ECONOMY.chestCoinsPerLevel * this.index;
    this.run = new LevelRun(this.map, battle, save.progress.chests[def.id] ?? [], chestCoins);
    this.layers = buildLayers(this, this.map);
    this.units = new UnitRenderer(this, this.app, battle, this.map);
    this.marker = new ObjectiveMarker(this);
    this.bodies = new LevelBodies(this, this.map, battle);
    const [w, h] = [this.map.width * TILE_SIZE, this.map.height * TILE_SIZE];
    this.cameras.main.setBounds(0, 0, w, h).startFollow(this.bodies.hero, true);
    controls.reset();
    hud.visible(true);
    hud.onRestart = () => this.scene.restart({ level: this.index });
    hud.onQuit = () => this.leave({ kind: "map" });
    // The loop stops in a hidden tab, so pausing cannot wait for the next update().
    const unwatch = watchPause(() => this.syncPause());
    this.events.once("shutdown", () => {
      this.battle = null;
      hud.show("none");
      unwatch();
    });
  }

  override update(_time: number, delta: number): void {
    const battle = this.battle!;
    this.syncPause(this.app.controls.consume("pause"));
    if (!this.paused) this.advance(clampDelta(delta));
    this.units.paused = this.paused;
    this.units.draw();
    this.layers.update(battle.hero);
    this.marker.update(this.run.objective(), this.cameras.main);
    const { hero } = battle;
    const { maxHp } = this.stats;
    const [chunk, skillReadyIn, coins] = [battle.chunk(hero), battle.skillReadyIn(), this.app.save.coins];
    this.app.hud.set({ hp: hero.hp, chunk, maxHp, potions: hero.potions, coins, skillReadyIn });
    if (!this.left && battle.phase !== "playing" && battle.sinceEnd() >= END_DELAY_MS) this.end();
  }

  /** Hook for automated playtests; null outside a level. */
  getState(): object | null {
    const battle = this.battle;
    if (!battle) return null;
    // This shape (selfId, players, ground y reported as z) is the external playtest contract.
    const p1 = { x: battle.hero.x, z: battle.hero.y, connected: true };
    return { phase: this.paused ? "paused" : battle.phase, selfId: "p1", players: { p1 } };
  }

  /** Development only: win as if the shrine was reached, or move the hero to a pixel position. */
  devWin(): void {
    this.battle?.finish();
  }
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
      else this.physics.world.resume();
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
    });
    for (const event of events) this.apply(event);
    this.bodies.write();
    this.units.update(dt);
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
        // shortcut: potion use is not saved until a shop can restock it.
        save.coins += event.coins;
        this.app.persist();
        break;
      case "lock":
      case "unlock":
        this.bodies.syncGates();
        sfx.play("gate");
        return;
      case "chest": {
        const opened = (save.progress.chests[this.map.def.id] ??= []);
        if (!opened.includes(event.index)) opened.push(event.index);
        save.coins += event.coins;
        this.app.persist();
        sfx.play("chest");
        return;
      }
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
    this.app.persist();
    const result = { ...this.run.result, firstClear };
    this.leave(next({ kind: "level", level: this.index }, won ? { type: "won", result } : { type: "died", result }, this.app.save));
  }

  private leave(screen: Screen): void {
    if (this.left) return;
    this.left = true;
    this.app.go(screen);
  }
}
