import type Phaser from "phaser";
import { clearFrame, createFrame, createFx } from "pixelfx";
import * as slash from "pixelfx/fx/melee/sword-slash";
import * as spin from "pixelfx/fx/melee/spin-slash";
import * as hit from "pixelfx/fx/impacts/hit-spark";
import * as poof from "pixelfx/fx/spawn/poof";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetMaster } from "../src/audio/master";
import { Sfx } from "../src/audio/sfx";
import { FEEL } from "../src/config/feel";
import { SWORDS } from "../src/config/shop";
import { bolt, dirt } from "../src/fx/graveFx";
import * as primitives from "../src/fx/primitives";
import { DEATH_MS } from "../src/game/death";
import { DamageNumbers, warnLit } from "../src/fx/hitFeedback";
import { EFFECTS, FxManager, placeFx, type FxName } from "../src/fx/FxManager";
import { admit, MAX_FX } from "../src/fx/pool";
import { DEPTH } from "../src/render/depth";

describe("admit", () => {
  it("drops the oldest effect past the limit", () => {
    const live = ["a", "b"];
    expect(admit(live, "c", 2)).toBe("a");
    expect(live).toEqual(["b", "c"]);
    expect(admit(live, "d", 3)).toBeNull();
  });

  it("passes over entries to keep, unless there is nothing else", () => {
    const keep = (item: string): boolean => item.startsWith("bolt");
    const live = ["bolt1", "a"];
    expect(admit(live, "b", 2, keep)).toBe("a");
    expect(live).toEqual(["bolt1", "b"]);
    expect(admit(["bolt1", "bolt2"], "bolt3", 2, keep)).toBe("bolt1");
  });
});

describe("sword looks", () => {
  it("gives every sword its own hit effect and swing colours", () => {
    const looks = Object.values(SWORDS).map((sword) => FEEL.swordLooks[sword.model]!);
    expect(new Set(looks.map((look) => look.hit)).size).toBe(looks.length);
    expect(new Set(looks.map((look) => look.palette.join())).size).toBe(looks.length);
  });
});

describe("placeFx", () => {
  // The spin is not here: its frame is cut on purpose.
  const mods = { slash, hit, poof, bolt, dirt };
  const angles = [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2, -2.5];

  it.each(Object.keys(mods) as (keyof typeof mods)[])("keeps every %s pixel inside its frame at any angle", (name) => {
    for (const angle of angles) {
      const p = placeFx(name, angle);
      const fx = createFx(mods[name], { x: p.tx, y: p.ty, flip: p.flip, angle: p.angle });
      const big = createFrame(600, 600, -300, -300);
      let drawn = 0;
      let outside = 0;
      while (!fx.done()) {
        fx.draw(clearFrame(big));
        for (let i = 0; i < big.color.length; i++) {
          if (big.color[i] === 0) continue;
          drawn++;
          const x = (i % big.w) + big.ox - p.left;
          const y = Math.floor(i / big.w) + big.oy - p.top;
          if (x < 0 || y < 0 || x >= p.w || y >= p.h) outside++;
        }
        fx.update(1 / 30);
      }
      expect(drawn).toBeGreaterThan(0);
      expect(outside).toBe(0);
    }
  });

  it.each(Object.entries(primitives))("keeps every pixel of %s inside its frame and inside 128x128", (_name, mod) => {
    const [width, height] = mod.meta.size;
    expect(Math.max(width, height)).toBeLessThanOrEqual(128);
    const [ox, oy] = mod.meta.origin;
    const big = createFrame(400, 400, -200, -200);
    const fx = createFx(mod, { x: 0, y: 0 });
    let drawn = 0;
    let outside = 0;
    // A looping effect never ends: two turns of it are enough.
    for (let t = 0; t < 2 * mod.meta.duration && !(fx.done() && !mod.meta.loop); t += 1 / mod.meta.fps) {
      fx.draw(clearFrame(big));
      big.color.forEach((color, i) => {
        if (color === 0) return;
        drawn++;
        const x = (i % big.w) + big.ox + ox;
        const y = Math.floor(i / big.w) + big.oy + oy;
        if (x < 0 || y < 0 || x >= width || y >= height) outside++;
      });
      fx.update(1 / mod.meta.fps);
    }
    expect(drawn).toBeGreaterThan(0);
    expect(outside).toBe(0);
  });

  it("keeps the forks of every lightning bolt inside its frame, whatever its shape", () => {
    const p = placeFx("bolt", 0);
    const big = createFrame(600, 600, -300, -300);
    let outside = 0;
    for (let n = 0; n < 200; n++) {
      // The first frame is the full-strength stroke, with every fork drawn.
      createFx(bolt, { x: p.tx, y: p.ty }).draw(clearFrame(big));
      big.color.forEach((color, i) => {
        const x = (i % big.w) + big.ox - p.left;
        const y = Math.floor(i / big.w) + big.oy - p.top;
        if (color !== 0 && (x < 0 || y < 0 || x >= p.w || y >= p.h)) outside++;
      });
    }
    expect(outside).toBe(0);
  });

  it("ends the gravestone effects before the gravestone is gone", () => {
    const { fallMs } = FEEL.death;
    for (const mod of [bolt, dirt]) expect(fallMs + mod.meta.duration * 1000).toBeLessThanOrEqual(DEATH_MS);
  });

  it("uses the effect's own size and origin when unrotated", () => {
    expect(placeFx("slash", 0)).toMatchObject({ tx: 0, ty: 0, flip: false, left: -44, top: -92, w: 136, h: 104 });
  });

  it("mirrors instead of turning upside down when facing left", () => {
    const p = placeFx("slash", Math.PI);
    expect(p.flip).toBe(true);
    expect(p.angle).toBeCloseTo(0);
  });
});

interface Fake {
  scene: Phaser.Scene;
  textures: Set<string>;
  depths: number[];
  counts: { uploads: number; destroys: number };
  shutdown: () => void;
  sizes: Map<string, string>;
  scales: number[];
  moves: string[];
}

function fakeScene(): Fake {
  const textures = new Set<string>();
  const depths: number[] = [];
  const counts = { uploads: 0, destroys: 0 };
  const sizes = new Map<string, string>();
  const scales: number[] = [];
  const moves: string[] = [];
  const listeners = new Map<string, () => void>();
  const scene = {
    textures: {
      createCanvas: (key: string, w: number, h: number) => {
        textures.add(key);
        sizes.set(key, `${w}x${h}`);
        return {
          context: {
            createImageData: () => ({ data: new Uint8ClampedArray(w * h * 4) }),
            putImageData: () => {
              counts.uploads++;
            },
          },
          refresh: () => {},
        };
      },
      remove: (key: string) => textures.delete(key),
    },
    add: {
      image: () => {
        const image = {
          setOrigin: () => image,
          setDepth: (depth: number) => {
            depths.push(depth);
            return image;
          },
          setScale: (scale: number) => {
            scales.push(scale);
            return image;
          },
          setPosition: (x: number, y: number) => {
            moves.push(`${x},${y}`);
            return image;
          },
          destroy: () => {
            counts.destroys++;
          },
        };
        return image;
      },
    },
    events: { once: (event: string, listener: () => void) => listeners.set(event, listener) },
  };
  const shutdown = (): void => listeners.get("shutdown")?.();
  return { scene: scene as unknown as Phaser.Scene, textures, depths, counts, shutdown, sizes, scales, moves };
}

describe("FxManager", () => {
  const mods = { slash, spin, hit, poof, bolt, dirt };

  it.each(Object.keys(mods) as (keyof typeof mods)[])("splits %s around the character only if it draws behind", (name) => {
    const fx = createFx(mods[name], { x: 0, y: 0 });
    const frame = createFrame(600, 600, -300, -300);
    let drawsBehind = false;
    while (!fx.done()) {
      fx.draw(clearFrame(frame), "back");
      drawsBehind ||= frame.color.some((c) => c !== 0) || frame.light.some((c) => c !== 0);
      fx.update(1 / 30);
    }
    const { scene, depths } = fakeScene();
    new FxManager(scene).play(name, 100, 120);
    expect(depths).toEqual(drawsBehind ? [119.5, 120.5] : [120]);
  });

  it("spreads the redraws of effects that start together over several updates", () => {
    const { scene, counts } = fakeScene();
    const fx = new FxManager(scene);
    // Five gravestones landing at once.
    for (let i = 0; i < 5; i++) {
      fx.play("bolt", i * 20, 0);
      fx.play("dirt", i * 20, 0);
    }
    const uploads = [counts.uploads];
    for (let i = 0; i < 12; i++) {
      const before = counts.uploads;
      fx.update(1000 / 60);
      uploads.push(counts.uploads - before);
    }
    expect(Math.max(...uploads)).toBeLessThanOrEqual(4);
    // Every one of them is on screen within two updates of the impact.
    expect(uploads[0]! + uploads[1]! + uploads[2]!).toBe(10);
  });

  it("keeps a lightning strike alive through a crowd of newer effects", () => {
    const { scene, textures } = fakeScene();
    const fx = new FxManager(scene);
    fx.play("bolt", 0, 0);
    const [strike] = textures;
    for (let i = 0; i < MAX_FX; i++) fx.play("spin", i, i);
    expect(textures.has(strike!)).toBe(true);
  });

  it("stops a looping effect on request, once, and frees its slot", () => {
    const { scene, textures, counts } = fakeScene();
    const fx = new FxManager(scene);
    const stop = fx.play("beam", 0, 0);
    for (let i = 0; i < 300; i++) fx.update(1000 / 30);
    expect(textures.size).toBe(1);
    stop();
    stop();
    expect(textures.size).toBe(0);
    expect(counts.destroys).toBe(1);
    // Nothing is left behind to push a newer effect out early.
    for (let i = 0; i < MAX_FX; i++) fx.play("hit", i, i);
    expect(textures.size).toBe(MAX_FX);
  });

  it("can sort an effect at another depth than where it is drawn", () => {
    const { scene, depths } = fakeScene();
    new FxManager(scene).play("bolt", 100, 103, 0, 121);
    expect(depths).toEqual([121]);
  });

  it("clamps long frames and frees both layers when the effect ends", () => {
    const { scene, textures, counts } = fakeScene();
    const fx = new FxManager(scene);
    fx.play("poof", 100, 120);
    fx.update(10_000);
    expect(textures.size).toBe(2);
    for (let i = 0; i < 60; i++) fx.update(1000 / 30);
    expect(textures.size).toBe(0);
    expect(counts.destroys).toBe(2);
  });

  it("uploads at the effect's 30 fps, not at the display rate", () => {
    const { scene, counts } = fakeScene();
    const fx = new FxManager(scene);
    fx.play("hit", 0, 0);
    expect(counts.uploads).toBe(1);
    fx.update(1000 / 120);
    expect(counts.uploads).toBe(1);
    for (let i = 1; i < 24; i++) fx.update(1000 / 120);
    expect(counts.uploads).toBe(7);
  });

  it("never holds more than MAX_FX effects and clear() frees them all", () => {
    const { scene, textures, counts } = fakeScene();
    const fx = new FxManager(scene);
    for (let i = 0; i < MAX_FX + 3; i++) fx.play("spin", i, i);
    expect(textures.size).toBe(MAX_FX * 2);
    expect(counts.destroys).toBe(6);
    fx.clear();
    expect(textures.size).toBe(0);
    expect(counts.destroys).toBe((MAX_FX + 3) * 2);
  });

  it("frees everything when the scene shuts down", () => {
    const { scene, textures, counts, shutdown } = fakeScene();
    const fx = new FxManager(scene);
    fx.play("spin", 0, 0);
    fx.play("slash", 0, 0);
    shutdown();
    expect(textures.size).toBe(0);
    expect(counts.destroys).toBe(3);
  });
});

describe("large skill effects", () => {
  const large = (Object.keys(EFFECTS) as FxName[]).filter((name) => EFFECTS[name].large);
  const run = (fx: FxManager, ms: number): void => {
    for (let t = 0; t < ms; t += 1000 / 60) fx.update(1000 / 60);
  };

  it("renders each from a frame of at most 128x128, scaled up, at 20 fps or less", () => {
    expect(large.length).toBeGreaterThan(3);
    for (const name of large) {
      const { scale = 1, fps = EFFECTS[name].mod.meta.fps } = EFFECTS[name];
      const { w, h } = placeFx(name, 0);
      expect([name, w * h <= 128 * 128, scale >= 2, fps <= 20]).toEqual([name, true, true, true]);
      const fake = fakeScene();
      new FxManager(fake.scene).play(name, 0, 0);
      expect([...fake.sizes.values()]).toContain(`${w}x${h}`);
      expect(fake.scales).toContain(scale);
    }
  });

  it("draws the large ones under every character and warning", () => {
    for (const name of large) {
      const { scene, depths } = fakeScene();
      new FxManager(scene).play(name, 100, 120);
      expect(depths).toHaveLength(1);
      expect(depths[0]).toBeLessThan(DEPTH.SHADOW - 0.1);
      expect(depths[0]).toBeGreaterThan(DEPTH.DECAL);
    }
  });

  it("keeps only one alive, and a crowd of small ones never drops it", () => {
    const { scene, textures } = fakeScene();
    const fx = new FxManager(scene);
    fx.play("nova", 0, 0);
    const first = [...textures];
    fx.play("inferno", 0, 0);
    expect(first.some((key) => textures.has(key))).toBe(false);
    const alive = [...textures];
    for (let i = 0; i < MAX_FX + 3; i++) fx.play("hit", i, i);
    expect(alive.every((key) => textures.has(key))).toBe(true);
  });

  it("redraws at the capped rate, not the module's 30 fps", () => {
    const { scene, counts } = fakeScene();
    const fx = new FxManager(scene);
    fx.play("nova", 0, 0);
    const layers = counts.uploads;
    run(fx, 500);
    expect(counts.uploads / layers).toBeLessThanOrEqual(11);
    expect(counts.uploads / layers).toBeGreaterThan(8);
  });

  it("ends at its life, even a looping effect", () => {
    const { scene, textures } = fakeScene();
    const fx = new FxManager(scene);
    fx.play("bubble", 0, 0, 0, 0, {}, { life: 1 });
    run(fx, 900);
    expect(textures.size).toBeGreaterThan(0);
    run(fx, 500);
    expect(textures.size).toBe(0);
  });

  it("moves with whoever it follows", () => {
    const { scene, moves } = fakeScene();
    const fx = new FxManager(scene);
    const hero = { x: 100, y: 100 };
    fx.play("bubble", hero.x, hero.y, 0, hero.y, {}, { follow: hero });
    hero.x = 130;
    fx.update(1000 / 60);
    const { left, top } = placeFx("bubble", 0);
    const [dx, dy] = EFFECTS.bubble.offset!;
    expect(moves.at(-1)).toBe(`${130 + dx + left},${100 + dy + top}`);
  });
});

describe("warnLit", () => {
  it("blinks with flashes on", () => {
    const lit = [0, FEEL.blinkMs, 2 * FEEL.blinkMs, 3 * FEEL.blinkMs].map((ms) => warnLit(true, ms));
    expect(lit).toEqual([true, false, true, false]);
  });

  it("stays lit with flashes off, whatever the time", () => {
    for (let ms = 0; ms < 2000; ms += 37) expect(warnLit(false, ms)).toBe(true);
  });
});

describe("DamageNumbers", () => {
  function setup(): { numbers: DamageNumbers; ys: number[]; counts: { colors: number } } {
    const ys: number[] = [];
    const counts = { colors: 0 };
    const add = {
      text: () => {
        const style = { color: "#fff" };
        const text = {
          style,
          setOrigin: () => text,
          setDepth: () => text,
          setVisible: () => text,
          setText: () => text,
          setAlpha: () => text,
          setY: () => text,
          setColor: (color: string) => {
            counts.colors++;
            style.color = color;
            return text;
          },
          setPosition: (_x: number, y: number) => {
            ys.push(y);
            return text;
          },
        };
        return text;
      },
    };
    return { numbers: new DamageNumbers({ add } as unknown as Phaser.Scene), ys, counts };
  }

  it("changes the colour only when it differs", () => {
    const { numbers, counts } = setup();
    // More shows than the pool holds, so texts are reused.
    for (let i = 0; i < 30; i++) numbers.show(1, i * 100, 0, "#111");
    expect(counts.colors).toBe(12);
    for (let i = 0; i < 12; i++) numbers.show(1, i * 100, 0, "#222");
    expect(counts.colors).toBe(24);
  });

  it("stacks numbers that appear at the same spot", () => {
    const { numbers, ys } = setup();
    numbers.show(35, 100, 100, "#111");
    numbers.show(20, 100, 100, "#111");
    numbers.show(10, 102, 99, "#111");
    const base = 100 - FEEL.numberLift;
    expect(ys).toEqual([base, base - FEEL.numberStackPx, 99 - FEEL.numberLift - 2 * FEEL.numberStackPx]);
  });

  it("does not move a number for one elsewhere or long gone", () => {
    const { numbers, ys } = setup();
    numbers.show(1, 100, 100, "#111");
    numbers.show(1, 100 + FEEL.numberStackPx, 100, "#111");
    numbers.update(FEEL.numberStackMs);
    ys.length = 0;
    numbers.show(1, 100, 100, "#111");
    expect(ys).toEqual([100 - FEEL.numberLift]);
  });
});

describe("Sfx", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // The mix is shared by the whole game: every test opens its own.
    resetMaster();
  });

  function stubAudio(): { contexts: number; oscillators: number; resumes: number } {
    const calls = { contexts: 0, oscillators: 0, resumes: 0 };
    const param = { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} };
    vi.stubGlobal(
      "AudioContext",
      class {
        state = "suspended";
        currentTime = 0;
        destination = {};
        constructor() {
          calls.contexts++;
        }
        resume(): Promise<void> {
          calls.resumes++;
          this.state = "running";
          return Promise.resolve();
        }
        createOscillator(): unknown {
          calls.oscillators++;
          return { type: "", frequency: param, connect: (n: unknown) => n, start: () => {}, stop: () => {} };
        }
        createGain(): unknown {
          return { gain: param, connect: (n: unknown) => n };
        }
        createDynamicsCompressor(): unknown {
          return { threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: (n: unknown) => n };
        }
      },
    );
    return calls;
  }

  it("stays silent before unlock and while muted", () => {
    const calls = stubAudio();
    const sfx = new Sfx();
    sfx.play("hit");
    expect(calls.contexts).toBe(0);
    sfx.unlock();
    sfx.muted = true;
    sfx.play("hit");
    expect(calls.oscillators).toBe(0);
    sfx.muted = false;
    sfx.play("win");
    expect(calls.oscillators).toBeGreaterThan(1);
  });

  it("can be unlocked repeatedly with one context", () => {
    const calls = stubAudio();
    const sfx = new Sfx();
    sfx.unlock();
    sfx.unlock();
    expect(calls).toMatchObject({ contexts: 1, resumes: 1 });
  });

  it.each(["context", "resume", "oscillator", "ramp"])("never throws when WebAudio fails at the %s", (broken) => {
    const fail = (): never => {
      throw new Error(broken);
    };
    const param = { setValueAtTime: () => {}, exponentialRampToValueAtTime: broken === "ramp" ? fail : () => {} };
    vi.stubGlobal(
      "AudioContext",
      class {
        state = broken === "resume" ? "suspended" : "running";
        currentTime = 0;
        destination = {};
        constructor() {
          if (broken === "context") fail();
        }
        resume = fail;
        createOscillator = (): unknown => (broken === "oscillator" ? fail() : { frequency: param });
        createGain = (): unknown => ({ gain: param });
      },
    );
    const sfx = new Sfx();
    expect(() => {
      sfx.unlock();
      sfx.play("hit");
    }).not.toThrow();
  });

  it("does nothing where WebAudio is missing", () => {
    vi.stubGlobal("AudioContext", undefined);
    const sfx = new Sfx();
    expect(() => {
      sfx.unlock();
      sfx.play("swing");
    }).not.toThrow();
  });
});
