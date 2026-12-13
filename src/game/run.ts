import { BODY_SIZE } from "../config/feel";
import { WORLD } from "../config/world";
import type { LevelResult } from "../types/flow";
import type { LevelMap } from "../types/level";
import type { Vec } from "../types/shared";
import type { Battle, BattleEvent, Intent } from "./battle";
import { TILE_SIZE } from "./levelMap";
import { WaveRunner } from "./waves";

export type RunEvent =
  | BattleEvent
  | { type: "lock"; arena: number }
  | { type: "unlock"; arena: number }
  | { type: "wave"; arena: number; index: number }
  /** fresh: never opened in an earlier run, so it pays coins. */
  | { type: "chest"; index: number; coins: number; fresh: boolean }
  | { type: "goal" };

/** One attempt at a level around its battle: arenas lock and run their waves, chests open, the shrine wins. */
export class LevelRun {
  private lockedArena: number | null = null;
  private runner: WaveRunner | null = null;
  private wave = 0;
  private readonly beaten = new Set<number>();
  private readonly openedNow = new Set<number>();
  private coins = 0;
  private timeMs = 0;
  private reached = false;

  /** Pixel centres of each arena's gates, worked out once: the objective is asked for every frame. */
  private readonly gateCentres: Vec[][];
  private readonly required: number;

  /** opened: chest indexes opened in earlier runs. chestCoins: what a fresh chest pays, before the coin ring. */
  constructor(
    private readonly map: LevelMap,
    private readonly battle: Battle,
    private readonly opened: readonly number[],
    private readonly chestCoins: number,
  ) {
    this.gateCentres = map.arenas.map((a) => a.gates.map(({ tx, ty }) => ({ x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE })));
    this.required = map.arenas.filter((a) => !a.optional).length;
  }

  /** The arena whose gates are shut, if any. */
  get locked(): number | null {
    return this.lockedArena;
  }

  /** Every required arena is cleared, so only the shrine is left. */
  get cleared(): boolean {
    // An optional arena may be beaten too, so count only the required ones.
    let done = 0;
    for (const a of this.map.arenas) if (!a.optional && this.beaten.has(a.index)) done++;
    return done >= this.required;
  }

  /** chests: how many were opened in this run. */
  get result(): Omit<LevelResult, "firstClear"> {
    const chests = this.openedNow.size;
    return { coins: this.coins, chests, chestsTotal: this.map.chests.length, timeMs: this.timeMs };
  }

  /** Test mode: ends the locked arena's fight, its waves to come included. The gates open on the next step. */
  clearArena(): void {
    this.runner?.skip();
    this.battle.killAll();
  }

  step(dtMs: number, intent: Intent): RunEvent[] {
    const { battle } = this;
    // A hit stop holds the level too: nothing locks, opens or wins while the battle stands still.
    const held = battle.hitStopped;
    const events: RunEvent[] = battle.step(dtMs, intent);
    for (const e of events) if (e.type === "kill") this.coins += e.coins;
    if (held || battle.phase !== "playing") return events;
    this.timeMs += dtMs;
    this.stepArenas(events);
    this.stepChests(events);
    if (!this.reached && this.cleared && this.near(this.map.goal, WORLD.goalRadiusPx)) {
      this.reached = true;
      battle.finish();
      events.push({ type: "goal" });
    }
    return events;
  }

  /** Where the hero should head: the next arena's nearest gate, nothing while locked in, then the shrine. */
  objective(): Vec | null {
    if (this.lockedArena !== null) return null;
    const next = this.map.arenas.find((a) => !a.optional && !this.beaten.has(a.index));
    if (!next) return this.map.goal;
    const { hero } = this.battle;
    let best: Vec | null = null;
    let bestDist = Infinity;
    for (const gate of this.gateCentres[next.index]!) {
      const dist = Math.hypot(gate.x - hero.x, gate.y - hero.y);
      if (dist < bestDist) [best, bestDist] = [gate, dist];
    }
    return best;
  }

  private stepArenas(events: RunEvent[]): void {
    const { map, battle } = this;
    if (this.lockedArena === null) {
      const arena = map.arenas.find((a) => !this.beaten.has(a.index) && this.bodyInside(a.inner));
      if (!arena) return;
      map.setGates(arena.index, true);
      this.lockedArena = arena.index;
      this.runner = new WaveRunner(arena.waves);
      this.wave = 0;
      events.push({ type: "lock", arena: arena.index });
    }
    const arena = map.arenas[this.lockedArena]!;
    const kinds = this.runner!.next(battle.enemies.length);
    if (kinds) {
      // An arena drawn without spawn points still works: its enemies come from the middle.
      const { x, y, w, h } = arena.inner;
      const middle = { x: (x + w / 2) * TILE_SIZE, y: (y + h / 2) * TILE_SIZE };
      kinds.forEach((kind, i) => battle.spawn(kind, arena.spawns[i % arena.spawns.length] ?? middle));
      events.push({ type: "wave", arena: arena.index, index: this.wave++ });
    } else if (this.runner!.cleared) {
      map.setGates(arena.index, false);
      this.beaten.add(arena.index);
      this.lockedArena = null;
      events.push({ type: "unlock", arena: arena.index });
    }
  }

  private stepChests(events: RunEvent[]): void {
    this.map.chests.forEach((chest, index) => {
      if (this.openedNow.has(index) || !this.near(chest, WORLD.chestRadiusPx)) return;
      this.openedNow.add(index);
      const fresh = !this.opened.includes(index);
      const coins = fresh ? Math.round(this.chestCoins * this.battle.stats.coinMul) : 0;
      this.coins += coins;
      events.push({ type: "chest", index, coins, fresh });
    });
  }

  private near(at: Vec, radius: number): boolean {
    const { hero } = this.battle;
    return Math.hypot(at.x - hero.x, at.y - hero.y) <= radius;
  }

  /** The hero's whole body is inside the tile rect, so a gate never closes on it. */
  private bodyInside(r: { x: number; y: number; w: number; h: number }): boolean {
    const { x, y } = this.battle.hero;
    const half = BODY_SIZE / 2;
    const [left, top] = [r.x * TILE_SIZE, r.y * TILE_SIZE];
    const [right, bottom] = [(r.x + r.w) * TILE_SIZE, (r.y + r.h) * TILE_SIZE];
    return x - half >= left && x + half <= right && y - half >= top && y + half <= bottom;
  }
}
