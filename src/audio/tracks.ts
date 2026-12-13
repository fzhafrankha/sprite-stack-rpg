import type { TrackId } from "../types/flow";

/** One note of a voice; times in beats from the start of the loop. */
export interface Note {
  at: number;
  length: number;
  /** MIDI note number; 69 is A4 = 440 Hz. */
  midi: number;
}

/** A voice plays one note at a time. `gain` is relative to the master volume. */
export interface Voice {
  wave: OscillatorType;
  gain: number;
  /** Seconds to fade in; a pad is slow, a pluck is not. */
  attack: number;
  notes: Note[];
}

export interface Track {
  bpm: number;
  lengthBeats: number;
  voices: Voice[];
}

/** A note placed by `notesBetween`: `at` is in beats from the start of the first loop. */
export interface ScheduledNote {
  voice: number;
  at: number;
  length: number;
  midi: number;
}

/** Master volume of the music, 0..1. Kept low: effects and the game come first. */
export const MUSIC_VOLUME = 0.07;

const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "A4", "C#3" or "Bb2" to a MIDI number. */
export function midiOf(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note name "${name}"`);
  const accidental = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + SEMITONE[m[1]!]! + accidental;
}

export const hzOf = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** "A2:2 .:1 C#4:0.5": a note name (or "." for a rest) and its length in beats, in order. */
export function parseNotes(source: string): { notes: Note[]; beats: number } {
  const notes: Note[] = [];
  let at = 0;
  for (const token of source.trim().split(/\s+/)) {
    const [name, beats] = token.split(":");
    const length = Number(beats);
    if (!name || !(length > 0)) throw new Error(`Bad note "${token}"`);
    if (name !== ".") notes.push({ at, length, midi: midiOf(name) });
    at += length;
  }
  return { notes, beats: at };
}

/** `length` beats for each name, e.g. seq(0.5, "A3", "C4") is "A3:0.5 C4:0.5". */
const seq = (length: number, ...names: string[]): string => names.map((n) => `${n}:${length}`).join(" ");
const times = (n: number, source: string): string => Array.from({ length: n }, () => source).join(" ");

type VoiceSource = [wave: OscillatorType, gain: number, attack: number, source: string];

function track(bpm: number, lengthBeats: number, voices: VoiceSource[]): Track {
  if (!(bpm > 0)) throw new Error("A track needs a tempo above 0");
  return {
    bpm,
    lengthBeats,
    voices: voices.map(([wave, gain, attack, source], i) => {
      const { notes, beats } = parseNotes(source);
      // A voice that is short or long would leave a gap or a clash where the loop joins.
      if (beats !== lengthBeats) throw new Error(`Voice ${i} is ${beats} beats, the loop is ${lengthBeats}`);
      return { wave, gain, attack, notes };
    }),
  };
}

// Eight bars of 4/4 each unless noted. Notes are written bar by bar.
export const TRACKS: Record<TrackId, Track> = {
  // A minor, slow and open: pads, a plain bass and a lonely tune.
  title: track(72, 32, [
    ["triangle", 0.5, 0.25, seq(4, "A3", "F3", "C4", "G3", "A3", "F3", "D3", "E3")],
    ["sine", 0.45, 0.3, seq(4, "C4", "A3", "E4", "B3", "C4", "A3", "F3", "G#3")],
    ["triangle", 0.6, 0.02, seq(2, "A2", "E2", "F2", "C3", "C2", "G2", "G2", "D3", "A2", "E2", "F2", "C3", "D2", "A2", "E2", "B2")],
    [
      "sine", 0.55, 0.04,
      "E5:2 C5:1 D5:1  C5:3 .:1  G4:1 C5:1 E5:2  D5:3 .:1  E5:2 A5:1 G5:1  F5:2 E5:1 C5:1  D5:2 F5:1 A4:1  B4:2 G#4:2",
    ],
  ]),

  // D minor, creeping: a root-fifth bass, a plucked arpeggio and a few high notes.
  forest: track(96, 32, [
    [
      "triangle", 0.7, 0.02,
      times(2, "D2:1.5 A2:0.5 D2:1.5 F2:0.5  Bb1:1.5 F2:0.5 Bb1:1.5 D2:0.5  G1:1.5 D2:0.5 G1:1.5 Bb1:0.5  A1:1.5 E2:0.5 A1:1.5 C#2:0.5"),
    ],
    [
      "square", 0.16, 0.01,
      times(2, [
        times(2, seq(0.5, "D4", "F4", "A4", "F4")),
        times(2, seq(0.5, "Bb3", "D4", "F4", "D4")),
        times(2, seq(0.5, "G3", "Bb3", "D4", "Bb3")),
        times(2, seq(0.5, "A3", "C#4", "E4", "C#4")),
      ].join(" ")),
    ],
    [
      "sine", 0.5, 0.05,
      ".:2 A4:2  G4:1 F4:1 D4:2  .:1 F4:1 Bb4:2  A4:3 .:1  .:2 D5:2  C5:1 Bb4:1 G4:2  F4:2 .:1 A4:1  C#5:2 E5:1 .:1",
    ],
  ]),

  // B minor, wide and cold: a thin pad, a slow bass, icy chimes and a high tune with room around it.
  peaks: track(84, 32, [
    ["triangle", 0.35, 0.5, seq(4, "D4", "B3", "G3", "A3", "D4", "F#4", "B3", "A#3")],
    ["triangle", 0.65, 0.03, "B2:3 .:1  G2:3 .:1  E2:3 .:1  F#2:3 .:1  B2:3 .:1  D2:3 .:1  G2:3 .:1  F#2:3 .:1"],
    [
      "square", 0.07, 0.005,
      [
        ["F#5", "B5", "D6"], ["D5", "G5", "B5"], ["E5", "G5", "B5"], ["C#5", "F#5", "A5"],
        ["F#5", "B5", "D6"], ["F#5", "A5", "D6"], ["D5", "G5", "B5"], ["C#5", "F#5", "A#5"],
      ].map(([a, b, c]) => `${a}:0.5 .:0.5 ${b}:0.5 .:1.5 ${c}:0.5 .:0.5`).join(" "),
    ],
    [
      "sine", 0.5, 0.08,
      "F#5:3 E5:1  D5:4  .:2 E5:1 G5:1  F#5:3 .:1  B5:2 A5:2  F#5:3 E5:1  D5:2 B4:2  C#5:3 .:1",
    ],
  ]),

  // D with a flat second and a sharp third, slow and swaying: a low pulse, a hand drum, plucked strings and a reed tune.
  desert: track(88, 32, [
    ["triangle", 0.6, 0.02, "D2:3 A2:1  D2:3 A2:1  Eb2:3 Bb2:1  D2:3 A2:1  G2:3 D2:1  G2:3 D2:1  Eb2:3 Bb2:1  D2:4"],
    ["triangle", 0.45, 0.001, times(8, "D3:0.25 .:0.75 D3:0.25 .:0.25 D3:0.25 .:0.25 A2:0.25 .:0.75 D3:0.25 .:0.75")],
    [
      "square", 0.08, 0.005,
      [
        times(2, times(2, seq(0.5, "D4", "F#4", "A4", "F#4"))),
        times(2, seq(0.5, "Eb4", "G4", "Bb4", "G4")),
        times(2, seq(0.5, "D4", "F#4", "A4", "F#4")),
        times(2, times(2, seq(0.5, "G3", "Bb3", "D4", "Bb3"))),
        times(2, seq(0.5, "Eb4", "G4", "Bb4", "G4")),
        times(2, seq(0.5, "D4", "F#4", "A4", "F#4")),
      ].join(" "),
    ],
    [
      "sine", 0.5, 0.08,
      ".:1 A4:1 Bb4:0.5 A4:0.5 G4:1  F#4:3 .:1  G4:1 Bb4:1 Eb5:1.5 D5:0.5  D5:3 .:1  .:1 D5:1 C5:0.5 Bb4:0.5 A4:1  Bb4:2 G4:2  Eb5:1 D5:1 C5:1 Bb4:1  A4:0.5 Bb4:0.5 A4:0.5 G4:0.5 F#4:0.5 Eb4:0.5 D4:1",
    ],
  ]),

  // C minor, hollow and slow: a low drone, a tolling bass, water dripping in the dark and a thin voice.
  crypt: track(72, 32, [
    ["triangle", 0.3, 0.6, seq(4, "C3", "C3", "Ab2", "G2", "C3", "Eb3", "Db3", "G2")],
    ["triangle", 0.65, 0.01, "C2:3 .:1  C2:3 .:1  Ab1:3 .:1  G1:2 G1:1 .:1  C2:3 .:1  Eb2:3 .:1  Db2:3 .:1  G1:2 G1:1 .:1"],
    [
      "square", 0.06, 0.001,
      times(2, ".:1.5 G5:0.25 .:2.25  .:2.75 Eb5:0.25 .:1  .:0.5 C6:0.25 .:1.75 Ab5:0.25 .:1.25  .:3.25 D5:0.25 .:0.5"),
    ],
    [
      "sine", 0.5, 0.15,
      ".:4  .:1 G4:1 C5:1 D5:1  Eb5:3 C5:1  D5:3 .:1  .:2 G5:2  F5:1 Eb5:2 .:1  Db5:2 F5:1 Ab5:1  G5:2 B4:1 .:1",
    ],
  ]),

  // E minor, driving: a kick on every beat, a chugging bass and shouted stabs.
  boss: track(144, 32, [
    // Triangle, not sine, so a phone speaker gets harmonics; a short high click on the beat carries the attack.
    ["triangle", 0.9, 0.001, times(32, "E2:0.5 .:0.5")],
    ["square", 0.12, 0.001, times(32, "E5:0.0625 .:0.9375")],
    [
      "sawtooth", 0.3, 0.005,
      [
        times(4, "E2:0.5 E2:0.5 E3:0.5 E2:0.5"),
        times(4, "C2:0.5 C2:0.5 C3:0.5 C2:0.5"),
        times(4, "D2:0.5 D2:0.5 D3:0.5 D2:0.5"),
        times(2, "B1:0.5 B1:0.5 B2:0.5 B1:0.5"),
        times(2, "C2:0.5 C2:0.5 C3:0.5 C2:0.5"),
      ].join(" "),
    ],
    [
      "square", 0.2, 0.005,
      times(2, ".:0.5 E4:0.5 .:0.5 G4:0.5 .:0.5 B4:0.5 .:1  .:0.5 C4:0.5 .:0.5 E4:0.5 .:0.5 G4:0.5 .:1  .:0.5 D4:0.5 .:0.5 F#4:0.5 .:0.5 A4:0.5 .:1  .:0.5 B3:0.5 .:0.5 D#4:0.5 .:0.5 F#4:0.5 .:1"),
    ],
    [
      "sawtooth", 0.18, 0.01,
      "E5:1 .:0.5 E5:0.5 G5:1 F#5:1  E5:1 B4:1 G4:2  C5:1 .:0.5 C5:0.5 E5:1 D5:1  C5:1 G4:1 E4:2  D5:1 .:0.5 D5:0.5 F#5:1 E5:1  D5:1 A4:1 F#4:2  B4:2 D#5:2 F#5:2 B5:2",
    ],
  ]),

  // F minor, cold: a held organ chord, a low pedal and a tune that climbs and falls back.
  castle: track(88, 32, [
    ["square", 0.14, 0.4, seq(8, "F3", "Db3", "Bb2", "C3")],
    ["square", 0.12, 0.4, seq(8, "C4", "F3", "F3", "G3")],
    ["triangle", 0.8, 0.03, times(2, "F2:2 .:1 F2:1  Db2:2 .:1 Db2:1  Bb1:2 .:1 Bb1:1  C2:2 .:1 C2:1")],
    [
      "triangle", 0.5, 0.06,
      "C5:2 Db5:1 C5:1  Ab4:4  F5:2 Eb5:1 Db5:1  C5:4  Db5:2 F5:1 Ab5:1  G5:3 F5:1  Eb5:2 F5:1 G5:1  Ab5:4",
    ],
  ]),

  // C major, warm: broken chords, a slow bass and a simple tune that comes home.
  ending: track(80, 32, [
    [
      "triangle", 0.35, 0.01,
      [
        times(2, seq(0.5, "C4", "E4", "G4", "E4")),
        times(2, seq(0.5, "B3", "D4", "G4", "D4")),
        times(2, seq(0.5, "A3", "C4", "E4", "C4")),
        times(2, seq(0.5, "F3", "A3", "C4", "A3")),
        times(2, seq(0.5, "C4", "E4", "G4", "E4")),
        times(2, seq(0.5, "B3", "D4", "G4", "D4")),
        times(2, seq(0.5, "F3", "A3", "C4", "A3")),
        times(2, seq(0.5, "C4", "E4", "G4", "E4")),
      ].join(" "),
    ],
    ["triangle", 0.7, 0.03, seq(4, "C2", "G2", "A2", "F2", "C2", "G2", "F2", "C2")],
    [
      "sine", 0.55, 0.04,
      "E5:2 G5:1 E5:1  D5:2 B4:2  C5:2 E5:1 A4:1  A4:2 C5:2  E5:2 G5:1 C6:1  B5:2 G5:2  A5:2 F5:1 A5:1  G5:4",
    ],
  ]),
};

/**
 * The notes that start in [from, to) beats, with the loop repeated as often as it needs.
 * Pure: the same range always gives the same notes, so the scheduler may ask in any slices.
 */
export function notesBetween(track: Track, from: number, to: number): ScheduledNote[] {
  const found: ScheduledNote[] = [];
  if (!(to > from)) return found;
  const { lengthBeats } = track;
  for (let loop = Math.max(0, Math.floor(from / lengthBeats)); loop * lengthBeats < to; loop++) {
    track.voices.forEach((voice, v) => {
      for (const note of voice.notes) {
        const at = loop * lengthBeats + note.at;
        if (at >= from && at < to) found.push({ voice: v, at, length: note.length, midi: note.midi });
      }
    });
  }
  return found.sort((a, b) => a.at - b.at || a.voice - b.voice);
}
