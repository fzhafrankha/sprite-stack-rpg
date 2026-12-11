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
  | "goal";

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

const SOUNDS: Record<SfxName, readonly Tone[]> = {
  swing: [{ wave: "triangle", from: 520, to: 180, at: 0, length: 0.09, volume: 0.12 }],
  hit: [{ wave: "square", from: 220, to: 60, at: 0, length: 0.08, volume: 0.14 }],
  hurt: [{ wave: "sawtooth", from: 180, to: 55, at: 0, length: 0.22, volume: 0.16 }],
  // A thunder crack over the thud of stone on earth.
  boom: [
    { wave: "sawtooth", from: 1600, to: 90, at: 0, length: 0.12, volume: 0.1 },
    { wave: "square", from: 90, to: 30, at: 0, length: 0.18, volume: 0.16 },
    { wave: "sine", from: 140, to: 35, at: 0, length: 0.45, volume: 0.32 },
  ],
  win: [
    { wave: "square", from: 523, to: 523, at: 0, length: 0.1, volume: 0.1 },
    { wave: "square", from: 659, to: 659, at: 0.1, length: 0.1, volume: 0.1 },
    { wave: "square", from: 784, to: 784, at: 0.2, length: 0.1, volume: 0.1 },
    { wave: "square", from: 1047, to: 1047, at: 0.3, length: 0.3, volume: 0.1 },
  ],
  // shortcut: placeholder tones below; the audio stream tunes them.
  throw: [{ wave: "triangle", from: 300, to: 700, at: 0, length: 0.1, volume: 0.1 }],
  slam: [{ wave: "sine", from: 120, to: 30, at: 0, length: 0.35, volume: 0.3 }],
  roar: [{ wave: "sawtooth", from: 90, to: 60, at: 0, length: 0.6, volume: 0.18 }],
  frost: [{ wave: "triangle", from: 1800, to: 600, at: 0, length: 0.3, volume: 0.08 }],
  chest: [
    { wave: "square", from: 660, to: 660, at: 0, length: 0.08, volume: 0.08 },
    { wave: "square", from: 990, to: 990, at: 0.08, length: 0.12, volume: 0.08 },
  ],
  gate: [{ wave: "square", from: 80, to: 50, at: 0, length: 0.25, volume: 0.14 }],
  buy: [{ wave: "square", from: 880, to: 1320, at: 0, length: 0.1, volume: 0.08 }],
  deny: [{ wave: "square", from: 160, to: 140, at: 0, length: 0.15, volume: 0.1 }],
  click: [{ wave: "square", from: 1200, to: 1200, at: 0, length: 0.03, volume: 0.05 }],
  goal: [
    { wave: "triangle", from: 523, to: 523, at: 0, length: 0.12, volume: 0.1 },
    { wave: "triangle", from: 784, to: 784, at: 0.12, length: 0.3, volume: 0.1 },
  ],
};

export class Sfx {
  muted = false;
  private context: AudioContext | null = null;

  /** Call from a user gesture: browsers keep audio suspended until then. Safe to call again. */
  unlock(): void {
    if (typeof AudioContext === "undefined") return;
    try {
      this.context ??= new AudioContext();
      // A refused resume leaves the game silent; the next gesture tries again.
      if (this.context.state !== "running") this.context.resume().catch(() => {});
    } catch {
      // No audio is better than a failed gesture handler.
    }
  }

  play(name: SfxName): void {
    const context = this.context;
    if (this.muted || !context) return;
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
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(start);
        oscillator.stop(end);
      }
    } catch {
      // The sound is skipped.
    }
  }
}
