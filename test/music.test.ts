import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetMaster } from "../src/audio/master";
import { Music } from "../src/audio/music";
import { hzOf, midiOf, notesBetween, parseNotes, TRACKS, type Track } from "../src/audio/tracks";
import type { TrackId } from "../src/types/flow";

const ids = Object.keys(TRACKS) as TrackId[];

describe("notation", () => {
  it("reads names, rests and lengths", () => {
    expect(midiOf("A4")).toBe(69);
    expect(midiOf("C#3")).toBe(49);
    expect(midiOf("Bb2")).toBe(46);
    expect(hzOf(69)).toBe(440);
    expect(parseNotes("A4:2 .:1 C5:0.5")).toEqual({
      beats: 3.5,
      notes: [
        { at: 0, length: 2, midi: 69 },
        { at: 3, length: 0.5, midi: 72 },
      ],
    });
  });

  it("rejects what it cannot read", () => {
    expect(() => parseNotes("H4:1")).toThrow();
    expect(() => parseNotes("A4:0")).toThrow();
    expect(() => parseNotes("A4")).toThrow();
  });
});

describe("tracks", () => {
  it("has a song per place, each with a tempo above 0 and voices that fill the loop exactly", () => {
    expect(ids.sort()).toEqual(["boss", "castle", "crypt", "desert", "ending", "forest", "peaks", "title"]);
    for (const id of ids) {
      const track = TRACKS[id];
      expect(track.bpm, id).toBeGreaterThan(0);
      expect(track.lengthBeats, id).toBeGreaterThan(0);
      for (const voice of track.voices) {
        expect(voice.gain).toBeGreaterThan(0);
        expect(voice.gain).toBeLessThanOrEqual(1);
        const last = voice.notes.at(-1)!;
        expect(last.at + last.length).toBeLessThanOrEqual(track.lengthBeats);
        for (const note of voice.notes) expect(note.at).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe.each(["peaks", "desert", "crypt"] as const)("%s song", (id) => {
  it("is a full song, not a drone, with a loop about as long as the others", () => {
    const { voices, lengthBeats, bpm } = TRACKS[id];
    expect(voices.length).toBeGreaterThanOrEqual(3);
    const seconds = (lengthBeats * 60) / bpm;
    expect(seconds).toBeGreaterThanOrEqual(20);
    expect(seconds).toBeLessThanOrEqual(30);
  });
});

describe("notesBetween", () => {
  const loop = (id: TrackId): Track => TRACKS[id];

  it("is deterministic and does not depend on how the range is cut", () => {
    for (const id of ids) {
      const track = loop(id);
      const whole = notesBetween(track, 3, 3 * track.lengthBeats + 1);
      expect(notesBetween(track, 3, 3 * track.lengthBeats + 1)).toEqual(whole);
      const pieces = [3, 17.25, track.lengthBeats, 2.5 * track.lengthBeats, 3 * track.lengthBeats + 1];
      const joined = pieces.slice(1).flatMap((end, i) => notesBetween(track, pieces[i]!, end));
      expect(joined, id).toEqual(whole);
    }
  });

  it("joins the loop without a gap: the second pass starts on the first note of the first", () => {
    for (const id of ids) {
      const track = loop(id);
      const first = notesBetween(track, 0, track.lengthBeats);
      const second = notesBetween(track, track.lengthBeats, 2 * track.lengthBeats);
      expect(second.length, id).toBe(first.length);
      expect(second[0]!.at).toBe(track.lengthBeats);
      expect(second.map((n) => ({ ...n, at: n.at - track.lengthBeats }))).toEqual(first);
    }
  });

  it("returns nothing for an empty or backwards range", () => {
    expect(notesBetween(TRACKS.title, 4, 4)).toEqual([]);
    expect(notesBetween(TRACKS.title, 5, 4)).toEqual([]);
  });

  it("includes a note exactly at the start and excludes one exactly at the end", () => {
    const track = loop("title");
    const at = track.voices[0]!.notes[1]!.at;
    expect(notesBetween(track, at, at + 0.001).some((n) => n.voice === 0 && n.at === at)).toBe(true);
    expect(notesBetween(track, at - 1, at).some((n) => n.voice === 0 && n.at === at)).toBe(false);
  });
});

describe("Music", () => {
  class FakeParam {
    value = 1;
    setValueAtTime(): void {}
    linearRampToValueAtTime(): void {}
    exponentialRampToValueAtTime(): void {}
    cancelScheduledValues(): void {}
  }
  class FakeNode {
    gain = new FakeParam();
    frequency = new FakeParam();
    threshold = new FakeParam();
    knee = new FakeParam();
    ratio = new FakeParam();
    attack = new FakeParam();
    release = new FakeParam();
    type = "";
    connect<T>(next: T): T {
      return next;
    }
    disconnect(): void {}
    start(): void {
      started += 1;
    }
    stop(): void {}
  }
  let started = 0;
  let state = "suspended";
  let hidden = false;
  let now = 0;
  const suspended: string[] = [];
  class FakeContext {
    destination = {};
    get currentTime(): number {
      return now;
    }
    get state(): string {
      return state;
    }
    resume(): Promise<void> {
      state = "running";
      suspended.push("resume");
      return Promise.resolve();
    }
    suspend(): Promise<void> {
      state = "suspended";
      suspended.push("suspend");
      return Promise.resolve();
    }
    createGain = (): FakeNode => new FakeNode();
    createOscillator = (): FakeNode => new FakeNode();
    createDynamicsCompressor = (): FakeNode => new FakeNode();
  }
  const listeners = new Map<string, () => void>();

  beforeEach(() => {
    vi.useFakeTimers();
    resetMaster();
    started = 0;
    state = "suspended";
    hidden = false;
    now = 0;
    suspended.length = 0;
    listeners.clear();
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal("window", { addEventListener: (t: string, f: () => void) => listeners.set(t, f) });
    vi.stubGlobal("document", {
      addEventListener: (t: string, f: () => void) => listeners.set(t, f),
      get hidden() {
        return hidden;
      },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** One gesture, then the context is running. */
  function gesture(): void {
    listeners.get("pointerup")!();
    state = "running";
  }

  it("stays silent until a gesture, then plays the song that was asked for", () => {
    const music = new Music();
    music.play("title");
    vi.advanceTimersByTime(300);
    expect(started).toBe(0);
    gesture();
    now = 0.1;
    vi.advanceTimersByTime(200);
    expect(started).toBeGreaterThan(0);
  });

  it("keeps scheduling as the clock moves, and does nothing while muted", () => {
    const music = new Music();
    gesture();
    music.play("forest");
    vi.advanceTimersByTime(100);
    const first = started;
    now = 2;
    vi.advanceTimersByTime(100);
    expect(started).toBeGreaterThan(first);
    music.muted = true;
    const muted = started;
    now = 4;
    vi.advanceTimersByTime(500);
    expect(started).toBe(muted);
    music.muted = false;
    expect(started).toBeGreaterThan(muted);
  });

  it("asking for the song already playing changes nothing, and stop ends the clock", () => {
    const music = new Music();
    gesture();
    music.play("boss");
    const before = started;
    music.play("boss");
    expect(started).toBe(before);
    music.stop();
    now = 3;
    vi.advanceTimersByTime(500);
    expect(started).toBe(before);
  });

  it("suspends the clock when the tab is hidden and resumes it when it is back", () => {
    new Music();
    gesture();
    hidden = true;
    listeners.get("visibilitychange")!();
    hidden = false;
    listeners.get("visibilitychange")!();
    expect(suspended).toEqual(["resume", "suspend", "resume"]);
  });
});

describe("tracks on a phone speaker", () => {
  it("has no sine voice that stays below 80 Hz, and the boss kick is not a pure sine", () => {
    for (const id of ids) {
      for (const voice of TRACKS[id].voices) {
        if (voice.wave !== "sine") continue;
        expect(Math.min(...voice.notes.map((n) => hzOf(n.midi))), id).toBeGreaterThanOrEqual(80);
      }
    }
    expect(TRACKS.boss.voices.some((v) => v.wave === "triangle" && v.notes[0]!.midi < 50)).toBe(true);
  });
});
