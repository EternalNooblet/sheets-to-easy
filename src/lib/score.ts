export type Pitch = {
  step: "C" | "D" | "E" | "F" | "G" | "A" | "B";
  alter: number;
  octave: number;
  midi: number;
  name: string;
};

export type NoteEvent = {
  onset: number;
  duration: number;
  staff: number;
  voice: number;
  pitches: Pitch[];
  rest: boolean;
  type: string;
  dots: number;
  accidental: string | null;
  tieStop: boolean;
  tieStart: boolean;
};

export type Measure = {
  number: string;
  index: number;
  events: NoteEvent[];
  beats: number;
  beatType: number;
  divisions: number;
  keyFifths: number;
  clefs: Record<number, "treble" | "bass" | "alto">;
};

export type Score = {
  title: string;
  composer: string | null;
  keyFifths: number;
  time: { beats: number; beatType: number };
  staves: number;
  divisions: number;
  measures: Measure[];
  noteCount: number;
  source: { kind: "pdf" | "image" | "musicxml"; name: string };
  warnings: string[];
};

export type ScoreResponse = {
  ok: true;
  score: Score;
};

export type ScoreError = {
  ok: false;
  error: string;
  detail?: string;
};

export const STEP_SEMITONES: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export const STEP_INDEX: Record<string, number> = {
  C: 0,
  D: 1,
  E: 2,
  F: 3,
  G: 4,
  A: 5,
  B: 6,
};

export const ACCIDENTAL_SYMBOLS: Record<string, string> = {
  "#": "♯",
  b: "♭",
  "##": "𝄪",
  bb: "𝄫",
  natural: "♮",
};

export const KEY_NAMES: Record<number, string> = {
  [-7]: "C♭ major",
  [-6]: "G♭ major",
  [-5]: "D♭ major",
  [-4]: "A♭ major",
  [-3]: "E♭ major",
  [-2]: "B♭ major",
  [-1]: "F major",
  0: "C major",
  1: "G major",
  2: "D major",
  3: "A major",
  4: "E major",
  5: "B major",
  6: "F♯ major",
  7: "C♯ major",
};

export function keySignatureName(fifths: number): string {
  return KEY_NAMES[Math.max(-7, Math.min(7, fifths))] ?? "C major";
}

export function pitchName(step: string, alter: number, octave: number): string {
  const symbol =
    alter === 1 ? "♯" : alter === -1 ? "♭" : alter === 2 ? "𝄪" : alter === -2 ? "𝄫" : "";
  return `${step}${symbol}${octave}`;
}

export function midiFor(step: string, alter: number, octave: number): number {
  return 12 * (octave + 1) + (STEP_SEMITONES[step] ?? 0) + alter;
}

export function diatonicIndex(step: string, octave: number): number {
  return octave * 7 + (STEP_INDEX[step] ?? 0);
}

export function isBlackKey(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
}

export function durationName(quarters: number): string {
  const table: Array<[number, string]> = [
    [4, "whole note"],
    [3, "dotted half note"],
    [2, "half note"],
    [1.5, "dotted quarter note"],
    [1, "quarter note"],
    [0.75, "dotted eighth note"],
    [0.5, "eighth note"],
    [0.375, "dotted sixteenth note"],
    [0.25, "sixteenth note"],
    [0.125, "thirty-second note"],
  ];
  const hit = table.find(([value]) => Math.abs(value - quarters) < 0.01);
  if (hit) return hit[1];
  if (quarters >= 4) return "whole note";
  if (quarters > 0) return "short note";
  return "note";
}

export function vexDuration(quarters: number, type?: string): { duration: string; dots: number } {
  const typeMap: Record<string, string> = {
    breve: "1/2",
    whole: "w",
    half: "h",
    quarter: "q",
    eighth: "8",
    "16th": "16",
    "32nd": "32",
    "64th": "64",
  };
  if (type && typeMap[type]) {
    return { duration: typeMap[type], dots: 0 };
  }
  const table: Array<[number, string]> = [
    [4, "w"],
    [3, "h"],
    [2, "h"],
    [1.5, "q"],
    [1, "q"],
    [0.75, "8"],
    [0.5, "8"],
    [0.375, "16"],
    [0.25, "16"],
    [0.125, "32"],
  ];
  const hit = table.find(([value]) => Math.abs(value - quarters) < 0.02);
  return { duration: hit ? hit[1] : "q", dots: 0 };
}

export function vexKey(pitch: Pitch): string {
  const suffix = pitch.alter === 1 ? "#" : pitch.alter === -1 ? "b" : "";
  return `${pitch.step.toLowerCase()}${suffix}/${pitch.octave}`;
}

export function vexKeySignature(fifths: number): string {
  const sharps = ["C", "G", "D", "A", "E", "B", "F#", "C#"];
  const flats = ["C", "F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb"];
  if (fifths >= 0) return sharps[Math.min(7, fifths)];
  return flats[Math.min(7, -fifths)];
}

export function timeSignature(beats: number, beatType: number): string {
  return `${beats}/${beatType}`;
}

export function shortHandLabel(hand: "left" | "right"): string {
  return hand === "right" ? "R.H." : "L.H.";
}
