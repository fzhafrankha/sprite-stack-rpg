import type { EnemyId } from "../types/shared";
import type { WaveEntry } from "../types/level";

export class WaveRunner {
  private index = 0;
  private done = false;

  constructor(private readonly waves: readonly (readonly WaveEntry[])[]) {}

  get cleared(): boolean {
    return this.done;
  }

  /** Drops the waves still to come. */
  skip(): void {
    this.index = this.waves.length;
  }

  /** Returns the next wave once no enemy is alive, otherwise null. */
  next(alive: number): EnemyId[] | null {
    if (alive > 0) return null;
    const wave = this.waves[this.index];
    if (!wave) {
      this.done = true;
      return null;
    }
    this.index++;
    return wave.flatMap(({ enemy, count }) => Array<EnemyId>(count).fill(enemy));
  }
}
