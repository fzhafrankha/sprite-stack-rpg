import type { TrackId } from "../types/flow";

/** Background music. shortcut: silent stub; the audio stream adds the sequencer and tracks. */
export class Music {
  muted = false;

  play(_track: TrackId): void {}

  stop(): void {}
}
