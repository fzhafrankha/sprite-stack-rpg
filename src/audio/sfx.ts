import { currentMaster, openMaster } from "./master";

export type SfxName =
  | "swing"
  | "hit"
  | "hurt"
  | "win"
  | "boom"
  | "throw"
  | "slam"
  | "roar"
  | "frost"
  | "chest"
  | "gate"
  | "buy"
  | "deny"
  | "click"
  | "goal"
  | "gust";

interface Tone {
  wave: OscillatorType;
  /** Pitch sweep in Hz. */
  from: number;
  to: number;
  /** Start offset and length in seconds. */
  at: number;
  length: number;
  volume: number;
}

const SILENCE = 0.001;

/** A note in a rising run: a held pitch of `length` seconds starting at `at`. */
const note = (wave: OscillatorType, hz: number, at: number, length: number, volume: number): Tone => ({
  wave,
  from: hz,
  to: hz,
  at,
  length,
  volume,
});

// Effects stay quieter than the music's peaks would suggest: they are short and sit on top of it.
const SOUNDS: Record<SfxName, readonly Tone[]> = {
  // Air over a blade.
  swing: [
    { wave: "triangle", from: 640, to: 200, at: 0, length: 0.09, volume: 0.1 },
    { wave: "sine", from: 1400, to: 500, at: 0, length: 0.06, volume: 0.04 },
  ],
  // A crack on top of a thump.
  hit: [
    { wave: "square", from: 280, to: 90, at: 0, length: 0.06, volume: 0.09 },
    { wave: "sine", from: 150, to: 50, at: 0, length: 0.1, volume: 0.17 },
    // A phone speaker cannot play 50 Hz: an octave-plus-a-fifth up carries the thump.
    { wave: "triangle", from: 300, to: 110, at: 0, length: 0.08, volume: 0.07 },
  ],
  hurt: [
    { wave: "sawtooth", from: 210, to: 70, at: 0, length: 0.2, volume: 0.11 },
    { wave: "square", from: 120, to: 45, at: 0.02, length: 0.22, volume: 0.07 },
  ],
  // A thunder crack over the thud of stone on earth.
  boom: [
    { wave: "sawtooth", from: 1500, to: 90, at: 0, length: 0.12, volume: 0.08 },
    { wave: "square", from: 90, to: 30, at: 0, length: 0.18, volume: 0.12 },
    { wave: "sine", from: 140, to: 35, at: 0, length: 0.45, volume: 0.3 },
    { wave: "triangle", from: 280, to: 75, at: 0, length: 0.35, volume: 0.1 },
  ],
  win: [
    note("triangle", 523, 0, 0.12, 0.12),
    note("triangle", 659, 0.12, 0.12, 0.12),
    note("triangle", 784, 0.24, 0.12, 0.12),
    note("triangle", 1047, 0.36, 0.45, 0.14),
    note("sine", 523, 0.36, 0.45, 0.08),
  ],
  // A stone whistling out of a sling.
  throw: [{ wave: "sine", from: 420, to: 980, at: 0, length: 0.12, volume: 0.09 }],
  slam: [
    { wave: "sine", from: 150, to: 28, at: 0, length: 0.4, volume: 0.3 },
    { wave: "triangle", from: 300, to: 70, at: 0, length: 0.3, volume: 0.1 },
    { wave: "sawtooth", from: 240, to: 60, at: 0, length: 0.12, volume: 0.07 },
  ],
  // Two growls a hair apart, so they beat against each other.
  roar: [
    { wave: "sawtooth", from: 112, to: 52, at: 0, length: 0.7, volume: 0.1 },
    { wave: "square", from: 106, to: 49, at: 0.02, length: 0.7, volume: 0.07 },
  ],
  frost: [
    { wave: "triangle", from: 2000, to: 700, at: 0, length: 0.35, volume: 0.07 },
    { wave: "sine", from: 1500, to: 900, at: 0.05, length: 0.3, volume: 0.05 },
  ],
  chest: [note("triangle", 784, 0, 0.09, 0.1), note("triangle", 988, 0.08, 0.09, 0.1), note("triangle", 1319, 0.16, 0.2, 0.1)],
  gate: [
    { wave: "square", from: 95, to: 45, at: 0, length: 0.3, volume: 0.1 },
    { wave: "sine", from: 62, to: 30, at: 0, length: 0.35, volume: 0.18 },
    { wave: "triangle", from: 125, to: 62, at: 0, length: 0.3, volume: 0.07 },
  ],
  buy: [note("square", 988, 0, 0.06, 0.07), note("square", 1319, 0.06, 0.14, 0.07)],
  deny: [note("square", 200, 0, 0.07, 0.08), note("square", 150, 0.09, 0.1, 0.08)],
  click: [note("triangle", 900, 0, 0.03, 0.06)],
  // Wind rising: the warning before a sandstorm gust.
  gust: [
    { wave: "triangle", from: 180, to: 520, at: 0, length: 0.7, volume: 0.07 },
    { wave: "sine", from: 260, to: 700, at: 0.15, length: 0.6, volume: 0.06 },
  ],
  goal: [note("triangle", 523, 0, 0.1, 0.11), note("triangle", 659, 0.1, 0.1, 0.11), note("triangle", 784, 0.2, 0.3, 0.12)],
};

export class Sfx {
  muted = false;

  /** Call from a user gesture: browsers keep audio suspended until then. Safe to call again. */
  unlock(): void {
    try {
      const context = openMaster()?.context;
      // A refused resume leaves the game silent; the next gesture tries again.
      if (context && context.state !== "running") context.resume().catch(() => {});
    } catch {
      // No audio is better than a failed gesture handler.
    }
  }

  play(name: SfxName): void {
    const master = currentMaster();
    if (this.muted || !master) return;
    const { context } = master;
    // Notes queued while suspended would all sound at once on resume.
    if (context.state !== "running") return;

    // play() runs inside the game loop, where a throw from a partial WebAudio would freeze the game.
    try {
      for (const tone of SOUNDS[name]) {
        const start = context.currentTime + tone.at;
        const end = start + tone.length;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = tone.wave;
        oscillator.frequency.setValueAtTime(tone.from, start);
        oscillator.frequency.exponentialRampToValueAtTime(tone.to, end);
        gain.gain.setValueAtTime(tone.volume, start);
        gain.gain.exponentialRampToValueAtTime(SILENCE, end);
        oscillator.connect(gain).connect(master.input);
        oscillator.start(start);
        oscillator.stop(end);
      }
    } catch {
      // The sound is skipped.
    }
  }
}
