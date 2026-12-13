// Small effects drawn from pixelfx primitives. The library's own versions of these (frost nova, ground
// slam, chest, loot beam, implosion, flame pillar) use frames up to 288x264 px, too slow for a phone
// when several are alive. Each effect here fits in 128x128 and is a closed-form function of its age.
import { hex, type FxModule, type Painter } from "pixelfx";

const TAU = Math.PI * 2;
/** Repeatable pseudo-random number in 0..1 for particle i, stream k. */
const noise = (i: number, k = 0): number => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const ease = (u: number): number => 1 - (1 - u) ** 3;

interface Spec {
  size: [number, number];
  origin: [number, number];
  duration: number;
  fps: number;
  loop?: boolean;
  /** t: seconds since the start; u: t / duration, 0..1 (wrapping when the effect loops). */
  draw(p: Painter, t: number, u: number): void;
}

function effect(spec: Spec): FxModule {
  const { draw, ...meta } = spec;
  return {
    meta: { loop: false, ...meta },
    create: () => {
      let t = 0;
      return {
        update(dt: number): void {
          t += dt;
        },
        draw(p: Painter): void {
          draw(p, t, spec.loop ? (t / spec.duration) % 1 : Math.min(1, t / spec.duration));
        },
      };
    },
  };
}

const DUST = ["#b09a82", "#8a765f", "#6b5a48"].map(hex);
const ICE = ["#62c8f4", "#a6ecff", "#dcfbff", "#ffffff"].map(hex);
const FIRE = ["#b13e53", "#ef7d57", "#ffcd75", "#fff4c2"].map(hex);
const GOLD = ["#c9a23a", "#ffcd75", "#fff4c2", "#ffffff"].map(hex);
const VOID = ["#3b1f5e", "#7a3fb5", "#b98cff", "#ffffff"].map(hex);

/** Dots round a squashed ring on the ground, flying out and fading. */
function wave(p: Painter, u: number, reach: number, colors: number[], count: number, size: number): void {
  const r = reach * ease(u);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + noise(i) * 0.3;
    const out = r * (0.85 + noise(i, 1) * 0.3);
    p.circle(Math.cos(a) * out, Math.sin(a) * out * 0.5, size * (1 - u * 0.6), colors[i % colors.length]!, 1 - u);
  }
}

/** Specks thrown up and falling back. */
function spray(p: Painter, t: number, count: number, speed: number, colors: number[], life: number): void {
  for (let i = 0; i < count; i++) {
    const age = t - noise(i, 2) * 0.1;
    if (age < 0 || age > life) continue;
    const a = -Math.PI / 2 + (noise(i, 3) - 0.5) * 1.6;
    const v = speed * (0.5 + noise(i, 4) * 0.5);
    p.circle(Math.cos(a) * v * age, Math.sin(a) * v * age + 90 * age * age, 1 + noise(i, 5), colors[i % colors.length]!, 1 - age / life);
  }
}

/** Hit of a thrown stone or orb on a wall or the hero. */
export const impact = effect({
  size: [48, 40],
  origin: [24, 28],
  duration: 0.3,
  fps: 20,
  draw(p, t, u) {
    p.circle(0, -6, 6 * (1 - u), ICE[3]!, 1);
    wave(p, u, 14, DUST, 8, 2);
    spray(p, t, 6, 50, DUST, 0.3);
  },
});

export const slam = effect({
  size: [112, 72],
  origin: [56, 44],
  duration: 0.55,
  fps: 20,
  draw(p, t, u) {
    p.ellipse(0, 0, 10 + 40 * ease(u), 5 + 20 * ease(u), DUST[2]!, 0.35 * (1 - u));
    wave(p, u, 46, DUST, 24, 3);
    spray(p, t, 14, 90, DUST, 0.5);
    if (u < 0.2) p.glow(0, -4, 22, FIRE[2]!, 0.6 * (1 - u / 0.2));
  },
});

export const frost = effect({
  size: [128, 80],
  origin: [64, 48],
  duration: 0.7,
  fps: 20,
  draw(p, t, u) {
    p.ellipse(0, 0, 12 + 46 * ease(u), 6 + 23 * ease(u), ICE[0]!, 0.4 * (1 - u));
    wave(p, u, 50, ICE, 28, 3);
    // Shards of ice standing up round the caster, then sinking back.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      const h = 14 * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (0.6 + noise(i));
      const [x, y] = [Math.cos(a) * 34 * ease(u), Math.sin(a) * 17 * ease(u)];
      p.rect(x - 1, y - h, 3, h, ICE[1 + (i % 2)]!, 1 - u * u);
    }
    p.glow(0, -4, 40, ICE[1]!, 0.5 * (1 - u));
  },
});

/** A boss changing phase: the air is drawn in, then thrown out. */
export const phase = effect({
  size: [96, 96],
  origin: [48, 72],
  duration: 0.8,
  fps: 20,
  draw(p, t, u) {
    if (u < 0.5) {
      const k = u / 0.5;
      p.ring(0, -24, 34 * (1 - k) + 4, 3, VOID[2]!, 0.4 + 0.6 * k);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const r = 40 * (1 - k) + 4;
        p.circle(Math.cos(a) * r, -24 + Math.sin(a) * r, 2, VOID[1 + (i % 2)]!, 0.5 + 0.5 * k);
      }
      p.glow(0, -24, 14 + 18 * k, VOID[1]!, 0.5 * k);
      return;
    }
    const k = (u - 0.5) / 0.5;
    p.circle(0, -24, 6 + 24 * ease(k), VOID[3]!, 1 - k);
    p.ring(0, -24, 10 + 36 * ease(k), 3, VOID[2]!, 1 - k);
    p.glow(0, -24, 44, VOID[1]!, 0.7 * (1 - k));
  },
});

export const flame = effect({
  size: [48, 80],
  origin: [24, 72],
  duration: 0.9,
  fps: 20,
  draw(p, t, u) {
    p.glow(0, -6, 26, FIRE[1]!, 0.5 * Math.sin(Math.PI * u));
    for (let i = 0; i < 14; i++) {
      const born = noise(i, 6) * 0.35;
      const age = (t - born) / 0.55;
      if (age < 0 || age > 1) continue;
      const x = (noise(i, 7) - 0.5) * 14 * (1 - age * 0.5);
      p.circle(x, -age * (36 + noise(i, 8) * 24), 4.5 * (1 - age) + 1, FIRE[Math.min(3, Math.floor(age * 4))]!, 1 - age * age);
    }
  },
});

export const chest = effect({
  size: [64, 56],
  origin: [32, 44],
  duration: 0.8,
  fps: 20,
  draw(p, t, u) {
    p.glow(0, -10, 24, GOLD[1]!, 0.6 * (1 - u));
    for (let i = 0; i < 14; i++) {
      const age = t - noise(i, 9) * 0.2;
      if (age < 0 || age > 0.6) continue;
      const k = age / 0.6;
      const [x, y] = [(noise(i, 10) - 0.5) * 36 * k, -8 - 34 * ease(k)];
      const c = GOLD[1 + (i % 3)]!;
      p.rect(x - 1, y, 3, 1, c, 1 - k);
      p.rect(x, y - 1, 1, 3, c, 1 - k);
    }
  },
});

/** A column of light over something worth walking to. It repeats until the scene ends. */
export const beam = effect({
  size: [32, 96],
  origin: [16, 90],
  duration: 1.2,
  fps: 20,
  loop: true,
  draw(p, t, u) {
    const pulse = 0.7 + 0.3 * Math.sin(u * TAU);
    p.rect(-3, -84, 7, 84, GOLD[1]!, 0.35 * pulse);
    p.rect(-1, -84, 3, 84, GOLD[3]!, 0.5 * pulse);
    p.glow(0, -6, 18, GOLD[1]!, 0.5 * pulse);
    for (let i = 0; i < 6; i++) {
      const k = (u + i / 6) % 1;
      p.rect(Math.round((noise(i, 11) - 0.5) * 10), -Math.round(k * 80), 1, 2, GOLD[2]!, 1 - k);
    }
  },
});

/** A sword blow, at chest height over the enemy. Small frames: several can be alive in a crowd. */
function blow(duration: number, draw: Spec["draw"]): FxModule {
  return effect({ size: [64, 64], origin: [32, 46], duration, fps: 20, draw });
}

/** `count` pieces flung out of the blow; each is drawn by `piece` at its place, fading by u. */
function burst(u: number, count: number, reach: number, piece: (x: number, y: number, i: number, a: number) => void): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + noise(i, 12) * 0.5;
    const r = reach * ease(u) * (0.7 + noise(i, 13) * 0.3);
    piece(Math.cos(a) * r, -12 + Math.sin(a) * r * 0.8, i, a);
  }
}

const STEEL = ["#566c86", "#9fb0c8", "#f4f4f4", "#ffffff"].map(hex);
const LEAF = ["#2f6b3a", "#4c9a3f", "#a7d65a", "#e4ffb0"].map(hex);
const DEEP_ICE = hex("#1d4f80");
const TOXIN = ["#3a1f5c", "#4c9a3f", "#a7d65a", "#e4ffb0"].map(hex);

/** Steel on flesh: a white cross-shaped spark, dark-rimmed so it reads on snow. */
export const hitSteel = blow(0.3, (p, _t, u) => {
  const long = 12 * (1 - u) + 2;
  p.rect(-long - 1, -13, long * 2 + 3, 3, STEEL[0]!, 1 - u);
  p.rect(-1, -12 - long - 1, 3, long * 2 + 3, STEEL[0]!, 1 - u);
  p.rect(-long, -12, long * 2 + 1, 1, STEEL[3]!, 1 - u * u);
  p.rect(0, -12 - long, 1, long * 2 + 1, STEEL[3]!, 1 - u * u);
  burst(u, 6, 20, (x, y) => p.rect(x, y, 2, 2, STEEL[1]!, 1 - u));
});

/** Thorns thrown out: each a short needle pointing away from the blow. */
function thorns(p: Painter, u: number, count: number, reach: number, length: number): void {
  burst(u, count, reach, (x, y, i, a) => {
    const at = (k: number): [number, number] => [x + Math.cos(a) * k, y + Math.sin(a) * k];
    // The dark rim first, all along, so it never covers the needle.
    for (let k = 0; k < length; k++) p.rect(at(k)[0] - 1, at(k)[1] - 1, 4, 4, LEAF[0]!, 1 - u * u);
    for (let k = 0; k < length; k++) p.rect(...at(k), 2, 2, LEAF[k === length - 1 ? 3 : 1 + (i % 2)]!, 1 - u * u);
  });
}

export const hitThorn = blow(0.3, (p, _t, u) => thorns(p, u, 7, 15, 6));

/** The second strike of the third hit. */
export const burstThorn = blow(0.45, (p, _t, u) => {
  p.ring(0, -12, 4 + 16 * ease(u), 2, LEAF[2]!, 1 - u);
  thorns(p, u, 12, 20, 7);
});

export const hitGold = blow(0.4, (p, _t, u) => {
  p.glow(0, -12, 22, GOLD[1]!, 0.7 * (1 - u));
  p.ring(0, -12, 4 + 18 * ease(u), 3, GOLD[0]!, 1 - u);
  burst(u, 8, 22, (x, y, i) => {
    p.rect(x - 2, y, 5, 1, GOLD[1 + (i % 3)]!, 1 - u * u);
    p.rect(x, y - 2, 1, 5, GOLD[1 + (i % 3)]!, 1 - u * u);
  });
});

export const hitEmber = blow(0.45, (p, t, u) => {
  p.glow(0, -10, 18, FIRE[1]!, 0.6 * (1 - u));
  for (let i = 0; i < 12; i++) {
    const age = Math.max(0, t - noise(i, 14) * 0.1) / 0.35;
    if (age > 1) continue;
    const [x, y] = [(noise(i, 15) - 0.5) * (22 + 14 * age), -6 - age * (14 + noise(i, 16) * 20) - noise(i, 17) * 8];
    const r = 2.5 * (1 - age) + 1;
    p.circle(x, y, r + 1, FIRE[0]!, 1 - age * age);
    p.circle(x, y, r, FIRE[1 + (i % 2)]!, 1 - age * age);
  }
});

/** Ice splinters: thin diamonds with a dark-blue base, thrown out and falling. */
export const hitFrost = blow(0.4, (p, _t, u) => {
  burst(u, 7, 20, (x, y, i) => {
    const h = 3 + Math.round(noise(i, 18) * 3);
    const fall = y + 14 * u * u;
    p.rect(x - 2, fall - h / 2 - 1, 5, h + 2, DEEP_ICE, 1 - u);
    p.rect(x - 1, fall - h / 2, 3, h, ICE[0]!, 1 - u);
    p.rect(x, fall - h / 2 - 1, 1, h + 2, ICE[1 + (i % 3)]!, 1 - u * u);
  });
});

/** Poison: bubbles rising and drops running down. */
export const hitVenom = blow(0.5, (p, t, u) => {
  for (let i = 0; i < 7; i++) {
    const age = Math.max(0, t - noise(i, 19) * 0.15) / 0.35;
    if (age > 1) continue;
    const x = (noise(i, 20) - 0.5) * 24;
    const y = -10 - age * (8 + noise(i, 21) * 14);
    const r = 2 + noise(i, 22) * 2.5;
    p.circle(x, y, r + 1, TOXIN[0]!, 0.8 * (1 - age * age));
    p.circle(x, y, r, TOXIN[1 + (i % 2)]!, 1 - age * age);
    p.rect(x - 1, y - 1, 1, 1, TOXIN[3]!, 1 - age);
  }
  for (let i = 0; i < 5; i++) p.rect((noise(i, 23) - 0.5) * 20, -12 + 14 * u * (0.5 + noise(i, 24)), 2, 3, TOXIN[2]!, 1 - u);
});
