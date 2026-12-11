// The two effects of a falling gravestone, built from pixelfx primitives. The library's own strike and
// ground effects use frames up to 288x264 px, too slow when a whole crowd dies at once on a phone.
import { hex, P, Particles, Rng, type FxImpl, type FxModule, type Painter } from "pixelfx";
import { stroke, zigzag } from "pixelfx/fx/lightning/_lib";
import { FEEL } from "../config/feel";

/** Dark to bright: deep blue edge, pale blue body, white core. */
const PALE = ["#16233a", "#2a4a78", "#4676b0", "#6aa6e0", "#8cc8ff", "#b8e2ff", "#e4f6ff", "#ffffff"].map(hex);
/** Browns and rock greys from the art palette. */
const EARTH = ["#6b3f2a", "#8a5a38", "#b07b46", "#5a5f73", "#787d92"];
const SKY = -140;
/** A fork is cut where it would leave the frame sideways or below, inked pixels included. */
const FORK_X = 52;
const FORK_Y = 12;
const { boltMs, boltGapMs, dirtMs } = FEEL.death;

// A new seed per instance, so strikes that land together do not look cloned.
let seed = 0;

export const bolt: FxModule = {
  meta: { size: [112, 176], origin: [56, 160], duration: boltMs / 1000, loop: false, fps: 20 },
  create(): FxImpl {
    const R = new Rng(++seed);
    const path = zigzag(R, R.range(8, 18) * (R.chance(0.5) ? 1 : -1), SKY, 0, 0, 0.16, 0.5);
    for (const { pts } of path.paths) {
      const out = pts.findIndex(([x, y]) => Math.abs(x) > FORK_X || y > FORK_Y);
      if (out >= 0) pts.length = out;
    }
    let t = 0;
    return {
      update(dt: number): void {
        t += dt;
      },
      draw(p: Painter): void {
        // One stroke, a short dark gap, then a weaker one that dies away.
        const [dark, again] = boltGapMs;
        const ms = t * 1000;
        const k = ms < dark ? 1 : ms < again ? 0 : (0.8 * (boltMs - ms)) / (boltMs - again);
        if (k <= 0) return;
        stroke(p, path, k, PALE, 1.2, { hero: t < 1 / 30, core: k > 0.6 ? 1 : 0, minY: SKY - 2 });
        p.circle(0, 0, 1 + 5 * k, PALE[5]!);
        p.circle(0, 0, 3 * k, PALE[7]!);
      },
    };
  },
};

export const dirt: FxModule = {
  meta: { size: [208, 96], origin: [104, 76], duration: dirtMs / 1000, loop: false, fps: 20 },
  create(): FxImpl {
    const R = new Rng(++seed);
    const grit = new Particles({ rng: R, ground: () => 0 });
    for (let i = 0; i < 56; i++) {
      const angle = -Math.PI / 2 + R.range(-0.8, 0.8);
      const speed = R.range(130, 260);
      grit.spawn(P.GRIT, R.range(-7, 7), -1, Math.cos(angle) * speed, Math.sin(angle) * speed, R.range(0.6, 0.9), R.pick(EARTH), i < 36 ? 2 : 1);
    }
    for (let i = 0; i < 8; i++) {
      const side = R.sign();
      grit.spawn(P.DUST, side * R.range(4, 9), -2, side * R.range(30, 80), -R.range(4, 20), R.range(0.35, 0.6), EARTH[1]!, R.range(3, 5));
    }
    return {
      update: (dt: number): void => grit.update(dt),
      draw: (p: Painter): void => grit.draw(p),
    };
  },
};
