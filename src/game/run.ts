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

  /** opened: chest indexes opened in earlier runs. chestCoins: what a fresh chest pays. */
  constructor(
    private readonly map: LevelMap,
    private readonly battle: Battle,
    private readonly opened: readonly number[],
    private readonly chestCoins: number,
  ) {}

  /** The arena whose gates are shut, if any. */
  get locked(): number | null {
    return this.lockedArena;
  }

  /** Every required arena is cleared, so only the shrine is left. */
  get cleared(): boolean {
    return this.map.arenas.every((a) => a.optional || this.beaten.has(a.index));
  }

  /** chests: how many were opened in this run. */
  get result(): Omit<LevelResult, "firstClear"> {
    const chests = this.openedNow.size;
    return { coins: this.coins, chests, chestsTotal: this.map.chests.length, timeMs: this.timeMs };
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
    const gates = next.gates.map(({ tx, ty }) => ({ x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE }));
    gates.sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y));
    return gates[0] ?? null;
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
      const coins = fresh ? this.chestCoins : 0;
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
