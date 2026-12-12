/** The one place the game's sound leaves through: effects and music are mixed here, then limited. */
export interface Master {
  context: AudioContext;
  /** Connect every sound here, never to the destination. */
  input: AudioNode;
}

/** Compressor and output level of the mix. Loud overlaps (a boom over the boss song) squash instead of clipping. */
export const MASTER = { level: 0.9, threshold: -14, knee: 18, ratio: 8, attack: 0.003, release: 0.25 };

let master: Master | null = null;

/** The mix, or null before the first gesture opened it. */
export function currentMaster(): Master | null {
  return master;
}

/** Opens the mix on first use; call from a user gesture. Null where Web Audio is missing or refuses. */
export function openMaster(): Master | null {
  if (master) return master;
  if (typeof AudioContext === "undefined") return null;
  try {
    // iOS mutes Web Audio while the ring switch is silent unless the page asks for playback.
    const session = (globalThis.navigator as { audioSession?: { type: string } } | undefined)?.audioSession;
    if (session) session.type = "playback";
    const context = new AudioContext();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = MASTER.threshold;
    compressor.knee.value = MASTER.knee;
    compressor.ratio.value = MASTER.ratio;
    compressor.attack.value = MASTER.attack;
    compressor.release.value = MASTER.release;
    const level = context.createGain();
    level.gain.value = MASTER.level;
    compressor.connect(level).connect(context.destination);
    master = { context, input: compressor };
  } catch {
    master = null;
  }
  return master;
}

/** For tests: forgets the opened mix. */
export function resetMaster(): void {
  master = null;
}
