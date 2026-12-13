import { HANDS, STATUS } from "../config/status";
import type { ResistId, Vec } from "../types/shared";
import type { StatusId, StatusView, ZoneDef, ZoneKind } from "../types/status";
import { graspZones, handsAt } from "./hands";
import { TILE_SIZE } from "./levelMap";
import { NO_GEAR } from "./loadout";

/** What a level puts on the hero: its biome's ambient status and its zones. */
export interface StatusEnv {
  ambient: StatusId | null;
  zones: readonly ZoneDef[];
  /** Zone kinds that drain the ambient meter. */
  relief: readonly ZoneKind[];
  /** The sandstorm's gusts push the hero. */
  storm: boolean;
}

export const NO_STATUS_ENV: StatusEnv = { ambient: null, zones: [], relief: [], storm: false };

/** What the battle applies to the hero this step. */
export interface StatusStep {
  /** Damage dealt this step, before armor. */
  damage: number;
  /** Multiplies the hero's walking speed. */
  speedMul: number;
  /** 0 grips as normal; towards 1 the hero keeps sliding (ice). */
  slide: number;
  /** How deep in quicksand the hero is, 0..1. */
  sink: number;
}

/** Text the HUD shows for each status, in the order it lists them. */
export const STATUS_LABEL: Record<StatusId, string> = { poison: "Poisoned", burn: "Burning", slow: "Slowed", cold: "Freezing", heat: "Overheating", dark: "Darkness", root: "Rooted" };
const ORDER = Object.keys(STATUS_LABEL) as StatusId[];
/** A HUD bar moves in this many notches, so the list is rebuilt only when one is crossed. */
const NOTCHES = 20;

/**
 * The hero's statuses. Pure and step-driven like Battle, so tests can run it without a scene.
 * A new dose refreshes a status and never stacks it. Cold, heat and dark come only from the biome's ambient.
 */
export class HeroStatus {
  /** Time left of poison, burn and slow. */
  private readonly left = { poison: 0, burn: 0, slow: 0, root: 0 };
  /** Time gathered towards the next damage tick. */
  private readonly since = { poison: 0, burn: 0, ambient: 0, sink: 0 };
  /** The biome's cold, heat or dark meter, 0..1. */
  private meter = 0;
  /** Time left of a hot drink: the meter stays empty. */
  private warmMs = 0;
  /** Time left in which the grasping hands cannot catch him again. */
  private immuneMs = 0;
  private readonly grasps: readonly ZoneDef[];
  /** The battle clock the sandstorm and the hands run on. */
  private clock = 0;
  private readonly out: StatusStep = { damage: 0, speedMul: 1, slide: 0, sink: 0 };
  private readonly notches: number[] = ORDER.map(() => 0);
  private list: StatusView[] = [];

  /** resist: share of each status's effect still suffered; it stretches the ticks and slows the cold meter. */
  constructor(
    readonly env: StatusEnv = NO_STATUS_ENV,
    private readonly resist: Readonly<Record<ResistId, number>> = NO_GEAR.resist,
  ) {
    this.grasps = graspZones(env.zones);
  }

  get clockMs(): number {
    return this.clock;
  }

  /** How deep the hero stands in quicksand, 0..1. */
  get sink(): number {
    return this.out.sink;
  }

  /** Whether a hero with his feet at `at` stands in quicksand. */
  onQuicksand(at: Vec): boolean {
    return this.inZone(at, "quicksand");
  }

  /** How far the crypt's dark has closed in, 0..1. */
  get darkness(): number {
    return this.env.ambient === "dark" ? this.meter : 0;
  }

  get rooted(): boolean {
    return this.left.root > 0;
  }

  /** Breaks the grasping hands' hold: a dash does. */
  release(): void {
    this.left.root = 0;
  }

  get warmLeftMs(): number {
    return Math.max(0, this.warmMs);
  }

  /** Ends poison and burn; false if there was neither. */
  cure(): boolean {
    const ill = this.left.poison > 0 || this.left.burn > 0;
    this.left.poison = this.left.burn = 0;
    return ill;
  }

  /** Empties the cold meter and holds it for ms; false where it is not cold or a drink is still working. */
  warm(ms: number): boolean {
    if (this.env.ambient !== "cold" || this.warmMs > 0) return false;
    this.meter = this.since.ambient = 0;
    this.warmMs = ms;
    return true;
  }

  /** Adds or refreshes a status: from a hit (the ice shaman's shard slows) or a zone. */
  apply(id: StatusId): void {
    // The ambient meters only build on their own.
    if (id === "cold" || id === "heat" || id === "dark") return;
    // A fresh dose starts its own rhythm; a refreshed one keeps it.
    if ((id === "poison" || id === "burn") && this.left[id] <= 0) this.since[id] = 0;
    this.left[id] = STATUS[id].durationMs;
  }

  clear(): void {
    this.left.poison = this.left.burn = this.left.slow = this.left.root = 0;
    this.since.poison = this.since.burn = this.since.ambient = this.since.sink = 0;
    this.meter = this.warmMs = this.immuneMs = this.out.sink = 0;
    // Back to the calm start of the storm, so no gust is left hanging over a finished fight.
    this.clock = 0;
  }

  /** Advances by dtMs with the hero's feet at `at`, in pixels. The returned object is reused. */
  step(dtMs: number, at: Vec): StatusStep {
    const out = this.out;
    out.damage = 0;
    out.speedMul = 1;
    out.slide = 0;
    this.clock += dtMs;
    if (this.inZone(at, "cursedPool")) this.apply("poison");
    if (this.inZone(at, "brazierFire")) this.apply("burn");
    if (this.inZone(at, "icePatch")) out.slide = 1 - STATUS.ice.grip;
    this.wade(dtMs, at);
    this.grasp(dtMs, at);
    this.burnDown("poison", dtMs);
    this.burnDown("burn", dtMs);
    if (this.left.slow > 0) {
      out.speedMul *= STATUS.slow.speedMul;
      this.left.slow -= dtMs;
    }
    if (this.left.root > 0) {
      out.speedMul = 0;
      this.left.root -= dtMs;
    }
    if (this.warmMs > 0) this.warmMs -= dtMs;
    else if (this.env.ambient === "cold" || this.env.ambient === "heat") this.expose(this.env.ambient, dtMs, at);
    else if (this.env.ambient === "dark") this.darken(dtMs, at);
    return out;
  }

  /** What the HUD lists, in a stable order. The same array until a bar moves a notch. */
  views(): StatusView[] {
    let changed = false;
    for (let i = 0; i < ORDER.length; i++) {
      const id = ORDER[i]!;
      const level =
        id === "cold" || id === "heat" || id === "dark" ? (id === this.env.ambient ? this.meter : 0) : Math.max(0, this.left[id]) / STATUS[id].durationMs;
      // The tolerance keeps a meter summed in small steps from showing one notch too many.
      const notch = Math.ceil(level * NOTCHES - 1e-6);
      if (notch !== this.notches[i]) {
        this.notches[i] = notch;
        changed = true;
      }
    }
    if (changed) {
      this.list = ORDER.flatMap((id, i) => (this.notches[i]! > 0 ? [{ id, label: STATUS_LABEL[id], level: this.notches[i]! / NOTCHES }] : []));
    }
    return this.list;
  }

  /** Quicksand drags the hero down while he is in it; out of it he rises again. */
  private wade(dtMs: number, at: Vec): void {
    const { speedMul, sunkSpeedMul, sinkMs, riseMs, tickMs, damage } = STATUS.quicksand;
    const { out } = this;
    if (!this.onQuicksand(at)) {
      out.sink = Math.max(0, out.sink - dtMs / riseMs);
      this.since.sink = 0;
      return;
    }
    out.sink = Math.min(1, out.sink + dtMs / sinkMs);
    // The tolerance keeps a depth summed in small steps from stopping just short of 1.
    if (out.sink > 1 - 1e-9) out.sink = 1;
    out.speedMul *= speedMul + (sunkSpeedMul - speedMul) * out.sink;
    if (out.sink < 1) return;
    this.since.sink += dtMs;
    if (this.since.sink < tickMs) return;
    this.since.sink -= tickMs;
    out.damage += damage;
  }

  /** The hands take whoever stands in their zone while they grip, then let him be for a while. */
  private grasp(dtMs: number, at: Vec): void {
    if (this.immuneMs > 0) {
      this.immuneMs -= dtMs;
      return;
    }
    for (let i = 0; i < this.grasps.length; i++) {
      if (!within(this.grasps[i]!, at) || handsAt(this.clock, i) !== "grab") continue;
      this.apply("root");
      this.immuneMs = HANDS.rootMs + HANDS.immuneMs;
      return;
    }
  }

  private burnDown(id: "poison" | "burn", dtMs: number): void {
    if (this.left[id] <= 0) return;
    const { tickMs, damage } = STATUS[id];
    this.since[id] += Math.min(dtMs, this.left[id]) * this.resist[id];
    this.left[id] -= dtMs;
    if (this.since[id] < tickMs) return;
    this.since[id] -= tickMs;
    this.out.damage += damage;
  }

  /** Cold and heat are the same meter: it builds out in the open, drains in a relief zone and bites when full. */
  private expose(id: "cold" | "heat", dtMs: number, at: Vec): void {
    const { buildPerSec, speedMul, tickMs, damage } = STATUS[id];
    const drain = id === "cold" ? STATUS.cold.warmPerSec : STATUS.heat.coolPerSec;
    this.fill(this.relieved(at) ? -drain : buildPerSec * this.resist[id], dtMs);
    if (this.meter < 1 - 1e-9) {
      this.since.ambient = 0;
      return;
    }
    this.out.speedMul *= speedMul;
    this.since.ambient += dtMs * this.resist[id];
    if (this.since.ambient < tickMs) return;
    this.since.ambient -= tickMs;
    this.out.damage += damage;
  }

  /** The dark only closes the view: no damage and no slow. */
  private darken(dtMs: number, at: Vec): void {
    this.fill(this.relieved(at) ? -STATUS.dark.liftPerSec : STATUS.dark.buildPerSec, dtMs);
  }

  private fill(perSec: number, dtMs: number): void {
    this.meter = Math.min(1, Math.max(0, this.meter + (perSec * dtMs) / 1000));
  }

  private relieved(at: Vec): boolean {
    for (const kind of this.env.relief) if (this.inZone(at, kind)) return true;
    return false;
  }

  private inZone(at: Vec, kind: ZoneKind): boolean {
    for (const z of this.env.zones) if (z.kind === kind && within(z, at)) return true;
    return false;
  }
}

/** Whether a point in pixels stands in a zone, which is in tiles. */
function within(z: ZoneDef, at: Vec): boolean {
  const tx = Math.floor(at.x / TILE_SIZE);
  const ty = Math.floor(at.y / TILE_SIZE);
  return tx >= z.x && tx < z.x + z.w && ty >= z.y && ty < z.y + z.h;
}
