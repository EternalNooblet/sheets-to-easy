// Seeded random pieces. The same seed always makes the same music, so a
// failure can be replayed exactly. Rhythms are built a beat at a time, the
// way printed music is normally written, and every bar adds up exactly.
import type { EventSpec, MeasureSpec, PitchSpec, ScoreSpec } from "./harness";

type Rng = () => number;

function lcg(seed: number): Rng {
  let state = (seed * 2654435761) >>> 0;
  for (let i = 0; i < 3; i += 1) state = (state * 1664525 + 1013904223) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const SHARP_ORDER = ["F", "C", "G", "D", "A", "E", "B"];
const FLAT_ORDER = ["B", "E", "A", "D", "G", "C", "F"];
const STEPS = ["C", "D", "E", "F", "G", "A", "B"];

function keyAlter(step: string, fifths: number): number {
  if (fifths > 0 && SHARP_ORDER.slice(0, fifths).includes(step)) return 1;
  if (fifths < 0 && FLAT_ORDER.slice(0, -fifths).includes(step)) return -1;
  return 0;
}

function scalePitches(fifths: number, low: number, high: number): PitchSpec[] {
  const out: PitchSpec[] = [];
  for (let octave = low; octave <= high; octave += 1) {
    for (const step of STEPS) out.push({ step, octave, alter: keyAlter(step, fifths) });
  }
  return out;
}

function pick<T>(rng: Rng, list: T[]): T {
  return list[Math.floor(rng() * list.length)];
}

type Dur = { duration: EventSpec["duration"]; dots?: number; quarters: number };

const QUARTER: Dur = { duration: "q", quarters: 1 };
const HALF: Dur = { duration: "h", quarters: 2 };
const DOTTED: Dur = { duration: "q", dots: 1, quarters: 1.5 };
const EIGHTH: Dur = { duration: "8", quarters: 0.5 };
const SIXTEENTH: Dur = { duration: "16", quarters: 0.25 };

const METERS: Record<string, { beats: number; unit: number; templates: Dur[][] }> = {
  "4/4": {
    beats: 4,
    unit: 1,
    templates: [[QUARTER], [EIGHTH, EIGHTH]],
  },
  "3/4": {
    beats: 3,
    unit: 1,
    templates: [[QUARTER], [EIGHTH, EIGHTH]],
  },
  "2/4": { beats: 2, unit: 1, templates: [[QUARTER], [EIGHTH, EIGHTH]] },
  "6/8": {
    beats: 2,
    unit: 1.5,
    templates: [[DOTTED], [EIGHTH, EIGHTH, EIGHTH]],
  },
  "2/2": { beats: 2, unit: 2, templates: [[HALF], [QUARTER, QUARTER], [EIGHTH, EIGHTH, QUARTER], [QUARTER, EIGHTH, EIGHTH]] },
};

function makeMeasure(
  rng: Rng,
  meter: (typeof METERS)[string],
  fifths: number,
  staff: 1 | 2,
  previous: PitchSpec | null,
): { measure: MeasureSpec; notes: PitchSpec[] } {
  // Keep melodies inside the staff (at most one ledger line), like normal
  // printed music for beginners.
  const withinStaff = (pitch: PitchSpec) => ["C", "D", "E", "F", "G"].includes(pitch.step);
  const range = staff === 1
    ? scalePitches(fifths, 4, 5).filter((pitch) => pitch.octave === 4 || withinStaff(pitch))
    : scalePitches(fifths, 2, 3).filter((pitch) => pitch.octave === 2 || withinStaff(pitch));
  const events: EventSpec[] = [];
  const used: PitchSpec[] = [];
  const accidentalState: Record<string, number> = {};
  let last = previous;

  const restFor = (dur: Dur): EventSpec => ({ rest: true, duration: dur.duration, ...(dur.dots ? { dots: dur.dots } : {}) });

  for (let beat = 0; beat < meter.beats; beat += 1) {
    if (rng() < 0.08) {
      // A whole-beat rest.
      const wholeBeat: Dur = meter.unit === 2 ? HALF : meter.unit === 1.5 ? DOTTED : QUARTER;
      events.push(restFor(wholeBeat));
      continue;
    }
    const template = pick(rng, meter.templates);
    const chordAt = Math.floor(rng() * template.length);
    const lastPitch = last;
    template.forEach((duration, position) => {
      if (rng() < 0.06) {
        events.push(restFor(duration));
        return;
      }
      let index = lastPitch ? range.findIndex((pitch) => pitch.step === lastPitch.step && pitch.octave === lastPitch.octave) : -1;
      if (index < 0) index = Math.floor(rng() * range.length);
      else index = Math.max(0, Math.min(range.length - 1, index + Math.floor(rng() * 5) - 2));
      const root = { ...range[index] };
      const notes = [root];
      if (position === chordAt && rng() < 0.4) {
        const up = Math.min(range.length - 1, index + 2);
        if (up > index) notes.push({ ...range[up] });
      }

      for (const note of notes) {
        const inKey = keyAlter(note.step, fifths);
        const desired = note.alter ?? inKey;
        const stateKey = `${note.step}${note.octave}`;
        const lastWritten = accidentalState[stateKey] ?? inKey;
        if (desired !== lastWritten) {
          if (desired === inKey) note.natural = true;
          accidentalState[stateKey] = desired;
        }
        note.alter = desired;
      }

      used.push(...notes);
      last = root;
      events.push({ notes, duration: duration.duration, ...(duration.dots ? { dots: duration.dots } : {}) });
    });
  }

  if (staff === 2) {
    for (const event of events) {
      event.staff = 2;
      event.voice = 2;
    }
  }
  return { measure: { number: "", events }, notes: used };
}

export function randomCase(seed: number, index: number): ScoreSpec {
  const rng = lcg(seed * 7919 + index * 104729);
  // Cycle the meters so a short run still covers all five; the old code drew
  // them from the first random value, which made all 20 pieces run in blocks.
  const meterNames = Object.keys(METERS);
  const meterName = meterNames[(index + seed) % meterNames.length];
  const meter = METERS[meterName];
  const [beats, beatType] = meterName.split("/").map(Number) as [number, number];
  const fifths = Math.floor(rng() * 9) - 4;
  const grand = rng() < 0.25;
  const measures: MeasureSpec[] = [];
  let previous: PitchSpec | null = null;

  for (let number = 0; number < 4; number += 1) {
    const built = makeMeasure(rng, meter, fifths, 1, previous);
    previous = built.notes[built.notes.length - 1] ?? previous;
    const measure = built.measure;
    if (number === 0) {
      measure.time = [beats, beatType];
      measure.keyFifths = fifths;
    }
    if (grand) {
      measure.clefs = { treble: "treble", bass: "bass" };
      measure.events = [...measure.events, ...makeMeasure(rng, meter, fifths, 2, null).measure.events];
    }
    measures.push(measure);
  }

  return {
    name: `random-${String(seed).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`,
    width: 1000,
    measuresPerSystem: 2,
    renderer: index % 2 === 0 ? "verovio" : "vexflow",
    ...(index % 2 === 1 ? { beams: false } : {}),
    measures,
  };
}

export function randomCases(count: number, seed = 1): ScoreSpec[] {
  return Array.from({ length: count }, (_, index) => randomCase(seed, index));
}
