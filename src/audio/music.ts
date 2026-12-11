import type { TrackId } from "../types/flow";
import { currentMaster, openMaster } from "./master";
import { hzOf, MUSIC_VOLUME, notesBetween, TRACKS, type ScheduledNote, type Track } from "./tracks";

/** How far ahead of the clock notes are handed to the audio thread, and how often that is topped up. */
const LOOKAHEAD_S = 0.4;
const TICK_MS = 100;
/** Fade between songs, and the first fade-in. */
const FADE_S = 0.6;
/** A note that is already this late is dropped, not played in a burst. */
const LATE_S = 0.08;
/** How far into the tail of a note its volume dies away. */
const RELEASE_S = 0.04;
const SILENCE = 0.0001;

interface Playing {
  id: TrackId;
  track: Track;
  out: GainNode;
  /** AudioContext time of beat 0. */
  startS: number;
  /** Beats before this one are already handed out. */
  nextBeat: number;
}

/**
 * Background music: a small sequencer over Web Audio that plays the songs of `tracks.ts` on a loop.
 * It opens its own audio context on the first user gesture, stops while the tab is hidden and
 * follows `muted`. `play` before that gesture is remembered and starts at the gesture.
 */
export class Music {
  private wanted: TrackId | null = null;
  private current: Playing | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private silent = false;

  constructor() {
    if (typeof window === "undefined") return;
    // Touch pointerdown is cancelled by the controls, so wait for the end of the gesture.
    for (const type of ["pointerup", "touchend", "keydown"]) {
      window.addEventListener(type, () => this.unlock(), { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", () => this.syncVisibility());
  }

  get muted(): boolean {
    return this.silent;
  }

  set muted(value: boolean) {
    if (value === this.silent) return;
    this.silent = value;
    if (value) this.halt();
    else if (this.wanted) this.begin(this.wanted);
  }

  /** Starts a song, fading out the one before. Asking for the song that is playing changes nothing. */
  play(id: TrackId): void {
    this.wanted = id;
    if (this.silent || this.current?.id === id) return;
    this.begin(id);
  }

  stop(): void {
    this.wanted = null;
    this.halt();
  }

  /** Call from a user gesture: browsers keep audio suspended until then. Safe to call again. */
  private unlock(): void {
    if (document.hidden) return;
    try {
      const context = openMaster()?.context;
      if (!context) return;
      // A refused resume is tried again at the next gesture.
      if (context.state !== "running") context.resume().catch(() => {});
      if (this.wanted && !this.silent && !this.current) this.begin(this.wanted);
    } catch {
      // No music is better than a failed gesture handler.
    }
  }

  private syncVisibility(): void {
    const context = currentMaster()?.context;
    if (!context) return;
    // A suspended clock does not advance, so the song picks up where it left off.
    if (document.hidden) context.suspend().catch(() => {});
    else context.resume().catch(() => {});
  }

  private begin(id: TrackId): void {
    const master = currentMaster();
    if (!master) return;
    const { context } = master;
    try {
      this.fadeOut(this.current);
      const out = context.createGain();
      out.gain.setValueAtTime(SILENCE, context.currentTime);
      out.gain.linearRampToValueAtTime(MUSIC_VOLUME, context.currentTime + FADE_S);
      out.connect(master.input);
      this.current = { id, track: TRACKS[id], out, startS: context.currentTime + 0.05, nextBeat: 0 };
      this.timer ??= setInterval(() => this.tick(), TICK_MS);
      this.tick();
    } catch {
      this.current = null;
    }
  }

  /** Fades everything out and stops the clock. */
  private halt(): void {
    this.fadeOut(this.current);
    this.current = null;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private fadeOut(song: Playing | null): void {
    const context = currentMaster()?.context;
    if (!song || !context) return;
    const now = context.currentTime;
    // Notes already queued for the old song keep sounding into a gain that is closing.
    song.out.gain.cancelScheduledValues(now);
    song.out.gain.setValueAtTime(Math.max(song.out.gain.value, SILENCE), now);
    song.out.gain.linearRampToValueAtTime(SILENCE, now + FADE_S);
    setTimeout(() => song.out.disconnect(), (FADE_S + 0.1) * 1000);
  }

  private tick(): void {
    const context = currentMaster()?.context;
    const song = this.current;
    if (!song || !context || context.state !== "running") return;
    try {
      const secondsPerBeat = 60 / song.track.bpm;
      const nowBeat = (context.currentTime - song.startS) / secondsPerBeat;
      // A tick that was held up must not hand out a backlog.
      song.nextBeat = Math.max(song.nextBeat, nowBeat - LATE_S / secondsPerBeat);
      const horizon = nowBeat + LOOKAHEAD_S / secondsPerBeat;
      for (const note of notesBetween(song.track, song.nextBeat, horizon)) this.schedule(song, note, secondsPerBeat);
      song.nextBeat = Math.max(song.nextBeat, horizon);
    } catch {
      // The notes of this tick are skipped; the game goes on.
    }
  }

  private schedule(song: Playing, note: ScheduledNote, secondsPerBeat: number): void {
    const context = currentMaster()!.context;
    const voice = song.track.voices[note.voice]!;
    const start = song.startS + note.at * secondsPerBeat;
    const end = start + note.length * secondsPerBeat;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = voice.wave;
    oscillator.frequency.value = hzOf(note.midi);
    // Up, hold, then die away in the last bit of the note, so notes do not click.
    const attackEnd = Math.max(start + 0.003, Math.min(start + voice.attack, end - RELEASE_S));
    gain.gain.setValueAtTime(SILENCE, start);
    gain.gain.linearRampToValueAtTime(voice.gain, attackEnd);
    gain.gain.setValueAtTime(voice.gain, Math.max(attackEnd, end - RELEASE_S));
    gain.gain.exponentialRampToValueAtTime(SILENCE, end);
    oscillator.connect(gain).connect(song.out);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }
}
