import type { ScoreSpec, MeasureSpec, EventSpec, PitchSpec } from "./harness";

const N = (step: string, octave: number, alter = 0, natural = false): PitchSpec => ({ step, octave, alter, natural });
const CH = (...notes: PitchSpec[]): PitchSpec[] => notes;

function m(events: EventSpec[], extra: Partial<MeasureSpec> = {}): MeasureSpec {
  return { number: "", events, ...extra };
}

const q = (pitch: PitchSpec | PitchSpec[], dots = 0): EventSpec => ({
  notes: Array.isArray(pitch) ? pitch : [pitch],
  duration: "q",
  dots,
});
const h = (pitch: PitchSpec | PitchSpec[], dots = 0): EventSpec => ({
  notes: Array.isArray(pitch) ? pitch : [pitch],
  duration: "h",
  dots,
});
const w = (pitch: PitchSpec | PitchSpec[]): EventSpec => ({
  notes: Array.isArray(pitch) ? pitch : [pitch],
  duration: "w",
});
const e = (pitch: PitchSpec | PitchSpec[], dots = 0): EventSpec => ({
  notes: Array.isArray(pitch) ? pitch : [pitch],
  duration: "8",
  dots,
});
const s = (pitch: PitchSpec | PitchSpec[], dots = 0): EventSpec => ({
  notes: Array.isArray(pitch) ? pitch : [pitch],
  duration: "16",
  dots,
});
const r = (duration: EventSpec["duration"], dots = 0): EventSpec => ({ rest: true, duration, dots });
const bass = (event: EventSpec): EventSpec => ({ ...event, staff: 2 });

/** A little helper for a measure that is one event, used to keep sums exact. */
const one = (event: EventSpec, extra: Partial<MeasureSpec> = {}): MeasureSpec => m([event], extra);

export const base = {
  width: 1000,
  measuresPerSystem: 4,
};

export const cases: ScoreSpec[] = [
  {
    ...base,
    name: "pitch-treble-staff",
    measures: [
      m([q(N("C", 4)), q(N("E", 4)), q(N("G", 4)), q(N("B", 4))], { time: [4, 4], keyFifths: 0 }),
      m([q(N("D", 5)), q(N("F", 5)), q(N("A", 5)), q(N("C", 6))]),
      m([q(N("C", 6)), q(N("A", 4)), q(N("F", 4)), q(N("D", 4))]),
      m([q(N("C", 4)), q(N("B", 4)), q(N("A", 4)), q(N("G", 4))]),
    ],
  },
  {
    ...base,
    name: "pitch-ledger-lines",
    measures: [
      m([q(N("A", 3)), q(N("B", 3)), q(N("C", 4)), q(N("D", 4))], { time: [4, 4] }),
      m([q(N("G", 5)), q(N("A", 5)), q(N("B", 5)), q(N("C", 6))]),
      m([q(N("C", 6)), q(N("D", 6)), q(N("E", 6)), q(N("F", 6))]),
    ],
  },
  {
    ...base,
    name: "pitch-accidentals",
    measures: [
      m([q(N("F", 4, 1)), q(N("F", 4, 0, true)), q(N("B", 4, -1)), q(N("B", 4, 0, true))], { time: [4, 4] }),
      m([q(N("C", 4, 1)), q(N("D", 4, 1)), q(N("E", 4, -1)), q(N("F", 4, 1))]),
      m([q(N("G", 4, -1)), q(N("A", 4, 1)), q(N("B", 4, -1)), q(N("C", 5, 0, true))]),
    ],
  },
  {
    ...base,
    name: "key-d-major",
    measures: [
      m([q(N("D", 4)), q(N("E", 4)), q(N("F", 4, 1)), q(N("G", 4))], { time: [4, 4], keyFifths: 2 }),
      m([q(N("A", 4)), q(N("B", 4)), q(N("C", 5, 1)), q(N("D", 5))]),
      m([q(N("F", 4, 1)), q(N("C", 5, 1)), q(N("G", 4)), q(N("D", 5))]),
    ],
  },
  {
    ...base,
    name: "key-bflat-major",
    measures: [
      m([q(N("B", 4, -1)), q(N("C", 5)), q(N("D", 5)), q(N("E", 5, -1))], { time: [4, 4], keyFifths: -2 }),
      m([q(N("F", 5)), q(N("G", 5)), q(N("A", 5)), q(N("B", 5, -1))]),
      m([q(N("E", 4, -1)), q(N("B", 4, -1)), q(N("F", 4)), q(N("C", 5))]),
    ],
  },
  {
    ...base,
    name: "key-e-major",
    measures: [
      m([q(N("E", 4)), q(N("F", 4, 1)), q(N("G", 4, 1)), q(N("A", 4))], { time: [4, 4], keyFifths: 4 }),
      m([q(N("B", 4)), q(N("C", 5, 1)), q(N("D", 5, 1)), q(N("E", 5))]),
    ],
  },
  {
    ...base,
    name: "durations-half-quarter",
    measures: [
      m([h(N("C", 4)), h(N("G", 4))], { time: [4, 4] }),
      m([h(N("E", 4)), q(N("F", 4)), q(N("A", 4))]),
      one(w(N("C", 5))),
    ],
  },
  {
    ...base,
    name: "durations-dotted",
    measures: [
      m([q(N("C", 4), 1), e(N("D", 4)), h(N("E", 4))], { time: [4, 4] }),
      m([h(N("G", 4), 1), q(N("A", 4))]),
      m([e(N("B", 4), 1), s(N("C", 5)), q(N("D", 5)), q(N("E", 5)), q(N("F", 5))]),
    ],
  },
  {
    ...base,
    name: "durations-eighths-sixteenths",
    measures: [
      m([e(N("C", 4)), e(N("D", 4)), e(N("E", 4)), e(N("F", 4)), e(N("G", 4)), e(N("A", 4)), e(N("B", 4)), e(N("C", 5))], {
        time: [4, 4],
      }),
      m([s(N("C", 5)), s(N("B", 4)), s(N("A", 4)), s(N("G", 4)), q(N("F", 4)), h(N("E", 4))]),
    ],
  },
  {
    ...base,
    name: "time-3-4",
    measures: [
      m([h(N("C", 4)), q(N("E", 4))], { time: [3, 4] }),
      m([q(N("G", 4)), q(N("F", 4)), q(N("E", 4))]),
      m([h(N("D", 4)), q(N("C", 4))]),
    ],
  },
  {
    ...base,
    name: "time-6-8",
    measures: [
      m([q(N("C", 4), 1), q(N("E", 4), 1)], { time: [6, 8] }),
      m([e(N("G", 4)), e(N("A", 4)), e(N("B", 4)), q(N("C", 5), 1)]),
      m([e(N("C", 5)), e(N("B", 4)), e(N("A", 4)), q(N("G", 4), 1)]),
    ],
  },
  {
    ...base,
    name: "time-2-2",
    measures: [
      m([h(N("C", 4)), h(N("G", 4))], { time: [2, 2] }),
      m([q(N("E", 4)), q(N("F", 4)), q(N("G", 4)), q(N("A", 4))]),
    ],
  },
  {
    ...base,
    name: "chords-triads",
    measures: [
      m([q(CH(N("C", 4), N("E", 4), N("G", 4))), q(CH(N("F", 4), N("A", 4), N("C", 5))), h(CH(N("G", 4), N("B", 4), N("D", 5)))], {
        time: [4, 4],
      }),
      m([q(CH(N("C", 4), N("E", 4))), q(CH(N("D", 4), N("F", 4), N("A", 4), N("C", 5))), h(CH(N("E", 4), N("G", 4), N("B", 4)))]),
    ],
  },
  {
    ...base,
    name: "chords-in-key",
    measures: [
      m(
        [
          q(CH(N("B", 4, -1), N("D", 5), N("F", 5))),
          q(CH(N("E", 5, -1), N("G", 5), N("B", 5, -1))),
          h(CH(N("F", 5), N("A", 5), N("C", 6))),
        ],
        { time: [4, 4], keyFifths: -1 },
      ),
      m([q(CH(N("C", 4), N("E", 4), N("G", 4))), q(CH(N("A", 4), N("C", 5), N("E", 5))), h(CH(N("F", 4), N("A", 4), N("C", 5)))]),
    ],
  },
  {
    ...base,
    name: "rests-and-onsets",
    measures: [
      m([r("q"), q(N("G", 4)), q(N("A", 4)), q(N("B", 4))], { time: [4, 4] }),
      m([q(N("C", 5)), r("h"), q(N("E", 5))]),
      m([h(N("D", 5)), r("q"), q(N("F", 5))]),
    ],
  },
  {
    ...base,
    name: "bass-clef",
    measures: [
      m([q(N("C", 3)), q(N("E", 3)), q(N("G", 3)), q(N("B", 3))], { time: [4, 4], clefs: { treble: "bass" } }),
      m([q(N("D", 4)), q(N("F", 4)), q(N("A", 4)), q(N("C", 5))]),
      m([q(N("C", 3)), q(N("G", 3)), q(N("E", 4)), q(N("C", 4))]),
    ],
  },
  {
    ...base,
    name: "grand-staff-hands",
    measuresPerSystem: 2,
    measures: [
      m([q(N("C", 5)), q(N("D", 5)), q(N("E", 5)), q(N("F", 5))], {
        time: [4, 4],
        clefs: { treble: "treble", bass: "bass" },
        events: [
          q(N("C", 5)),
          q(N("D", 5)),
          q(N("E", 5)),
          q(N("F", 5)),
          bass(h(CH(N("C", 3), N("E", 3), N("G", 3)))),
          bass(h(CH(N("F", 2), N("A", 2), N("C", 3)))),
        ],
      }),
      m([
        q(N("G", 5)),
        q(N("A", 5)),
        q(N("B", 5)),
        q(N("C", 6)),
        bass(h(CH(N("G", 2), N("B", 2), N("D", 3)))),
        bass(h(CH(N("C", 3), N("E", 3), N("G", 3)))),
      ]),
    ],
  },
  {
    ...base,
    name: "grand-staff-bass-melody",
    measuresPerSystem: 2,
    measures: [
      m([], {
        time: [3, 4],
        clefs: { treble: "treble", bass: "bass" },
        events: [
          h(N("E", 5)),
          q(N("D", 5)),
          bass(q(N("C", 3))),
          bass(q(N("G", 3))),
          bass(q(N("C", 3))),
        ],
      }),
    ],
  },
  {
    ...base,
    name: "multi-system",
    measures: [
      m([q(N("C", 4)), q(N("D", 4)), q(N("E", 4)), q(N("F", 4))], { time: [4, 4], keyFifths: 0 }),
      m([q(N("G", 4)), q(N("A", 4)), q(N("B", 4)), q(N("C", 5))]),
      m([q(N("D", 5)), q(N("C", 5)), q(N("B", 4)), q(N("A", 4))]),
      m([q(N("G", 4)), q(N("F", 4)), q(N("E", 4)), q(N("D", 4))]),
      m([q(N("C", 4)), q(N("E", 4)), q(N("G", 4)), q(N("C", 5))]),
      m([h(N("B", 4)), h(N("D", 5))]),
      m([h(N("C", 5)), h(N("A", 4))]),
      one(w(N("G", 4))),
    ],
    measuresPerSystem: 4,
  },
  {
    ...base,
    name: "mixed-piece",
    renderer: "verovio",
    measuresPerSystem: 4,
    measures: [
      m([q(N("C", 4)), e(N("D", 4)), e(N("E", 4)), h(N("F", 4, 1))], { time: [4, 4], keyFifths: 1 }),
      m([q(CH(N("G", 4), N("B", 4))), q(N("A", 4)), q(N("F", 4, 1)), q(N("D", 5))]),
      m([h(N("B", 4)), s(N("A", 4)), s(N("G", 4)), s(N("F", 4, 1)), s(N("E", 4)), q(N("G", 4))]),
      m([q(N("D", 5)), q(N("C", 5)), e(N("B", 4)), e(N("A", 4)), q(N("G", 4))]),
      m([q(CH(N("E", 4), N("G", 4), N("B", 4))), q(N("F", 4, 1)), q(N("A", 4)), q(N("C", 5))]),
      m([h(N("B", 4)), q(N("G", 4)), q(N("E", 4))]),
    ],
  },

  {
    ...base,
    name: "pitch-high-ledger",
    measures: [
      m([q(N("C", 6)), q(N("D", 6)), q(N("E", 6)), q(N("F", 6))], { time: [4, 4] }),
      m([q(N("G", 6)), q(N("A", 6)), q(N("B", 6)), q(N("C", 7))]),
      m([q(N("C", 7)), q(N("A", 6)), q(N("F", 6)), q(N("D", 6))]),
    ],
  },
  {
    ...base,
    name: "pitch-low-ledger",
    measures: [
      m([q(N("C", 2)), q(N("D", 2)), q(N("E", 2)), q(N("F", 2))], { time: [4, 4], clefs: { treble: "bass" } }),
      m([q(N("G", 2)), q(N("A", 2)), q(N("B", 2)), q(N("C", 3))]),
      m([q(N("A", 3)), q(N("F", 3)), q(N("D", 3)), q(N("B", 2))]),
    ],
  },
  {
    ...base,
    name: "key-b-major-five-sharps",
    measures: [
      m([q(N("B", 3)), q(N("C", 4, 1)), q(N("D", 4, 1)), q(N("E", 4))], { time: [4, 4], keyFifths: 5 }),
      m([q(N("F", 4, 1)), q(N("G", 4, 1)), q(N("A", 4, 1)), q(N("B", 4))]),
      m([q(N("E", 4)), q(N("A", 4, 1)), q(N("D", 4, 1)), q(N("C", 4, 1))]),
    ],
  },
  {
    ...base,
    name: "key-dflat-major-five-flats",
    measures: [
      m([q(N("D", 4, -1)), q(N("E", 4, -1)), q(N("F", 4)), q(N("G", 4, -1))], { time: [4, 4], keyFifths: -5 }),
      m([q(N("A", 4, -1)), q(N("B", 4, -1)), q(N("C", 5)), q(N("D", 5, -1))]),
      m([q(N("G", 4, -1)), q(N("C", 5)), q(N("F", 4)), q(N("B", 4, -1))]),
    ],
  },
  {
    ...base,
    name: "key-fsharp-major-six-sharps",
    measures: [
      m([q(N("F", 4, 1)), q(N("G", 4, 1)), q(N("A", 4, 1)), q(N("B", 4))], { time: [4, 4], keyFifths: 6 }),
      m([q(N("C", 5, 1)), q(N("D", 5, 1)), q(N("E", 5, 1)), q(N("F", 5, 1))]),
    ],
  },
  {
    ...base,
    name: "time-12-8",
    measures: [
      m([q(N("C", 4), 1), q(N("E", 4), 1), q(N("G", 4), 1), q(N("C", 5), 1)], { time: [12, 8] }),
      m([e(N("C", 5)), e(N("B", 4)), e(N("A", 4)), e(N("G", 4)), e(N("F", 4)), e(N("E", 4)), q(N("D", 4), 1), q(N("G", 4), 1)]),
    ],
  },
  {
    ...base,
    name: "time-9-8",
    measures: [
      m([q(N("G", 4), 1), e(N("A", 4)), e(N("B", 4)), q(N("C", 5), 1), e(N("B", 4))], { time: [9, 8] }),
      m([e(N("A", 4)), e(N("G", 4)), e(N("F", 4)), q(N("E", 4), 1), q(N("D", 4), 1)]),
    ],
  },
  {
    ...base,
    name: "time-3-8",
    measures: [
      m([e(N("C", 4)), e(N("D", 4)), e(N("E", 4))], { time: [3, 8] }),
      m([q(N("F", 4)), e(N("G", 4))]),
      m([e(N("A", 4)), e(N("B", 4)), e(N("C", 5))]),
    ],
  },
  {
    ...base,
    name: "rests-compound",
    measures: [
      m([r("q", 1), e(N("G", 4)), e(N("A", 4)), e(N("B", 4))], { time: [6, 8] }),
      m([e(N("C", 5)), r("8"), e(N("E", 5)), q(N("D", 5), 1)]),
      m([q(N("C", 5), 1), r("q", 1)]),
    ],
  },
  {
    ...base,
    name: "chords-four-five",
    measures: [
      m(
        [
          q(CH(N("C", 4), N("E", 4), N("G", 4), N("B", 4))),
          q(CH(N("D", 4), N("F", 4), N("A", 4), N("C", 5))),
          h(CH(N("C", 4), N("E", 4), N("G", 4), N("B", 4), N("D", 5))),
        ],
        { time: [4, 4] },
      ),
      m([
        w(CH(N("G", 3), N("B", 3), N("D", 4), N("F", 4), N("A", 4))),
      ]),
    ],
  },
  {
    ...base,
    name: "chords-octaves",
    measures: [
      m([q(CH(N("C", 4), N("C", 5))), q(CH(N("G", 3), N("G", 4))), h(CH(N("F", 4), N("F", 5)))], { time: [4, 4] }),
      m([q(CH(N("A", 3), N("A", 4))), q(CH(N("E", 4), N("E", 5))), h(CH(N("C", 4), N("C", 5)))]),
    ],
  },
  {
    ...base,
    name: "key-change",
    measures: [
      m([q(N("C", 4)), q(N("D", 4)), q(N("E", 4)), q(N("F", 4))], { time: [4, 4], keyFifths: 0 }),
      m([q(N("G", 4)), q(N("A", 4)), q(N("B", 4)), q(N("C", 5))]),
      m([q(N("D", 5)), q(N("B", 4)), q(N("G", 4)), q(N("F", 4, 1))], { keyFifths: 1 }),
      m([q(N("A", 4)), q(N("F", 4, 1)), q(N("D", 5)), q(N("C", 5))]),
    ],
  },
  {
    ...base,
    name: "clef-change",
    measures: [
      m([q(N("C", 4)), q(N("E", 4)), q(N("G", 4)), q(N("C", 5))], { time: [4, 4] }),
      m([q(N("D", 5)), q(N("B", 4)), q(N("G", 4)), q(N("E", 4))]),
      m([q(N("C", 3)), q(N("E", 3)), q(N("G", 3)), q(N("C", 4))], { clefs: { treble: "bass" } }),
      m([q(N("F", 3)), q(N("A", 3)), q(N("C", 4)), q(N("E", 4))]),
    ],
  },
  {
    ...base,
    name: "time-change",
    measures: [
      m([q(N("C", 4)), q(N("D", 4)), q(N("E", 4)), q(N("F", 4))], { time: [4, 4] }),
      m([q(N("G", 4)), q(N("A", 4)), q(N("B", 4))], { time: [3, 4] }),
      m([h(N("D", 5)), q(N("B", 4))]),
    ],
  },
  {
    ...base,
    name: "repeated-notes",
    measures: [
      m([e(N("C", 4)), e(N("C", 4)), e(N("C", 4)), e(N("C", 4)), e(N("C", 4)), e(N("C", 4)), e(N("C", 4)), e(N("C", 4))], {
        time: [4, 4],
      }),
      m([q(N("G", 4)), q(N("G", 4)), q(N("G", 4)), q(N("G", 4))]),
    ],
  },
  {
    ...base,
    name: "chromatic-run",
    measures: [
      m([q(N("C", 4)), q(N("C", 4, 1)), q(N("D", 4)), q(N("D", 4, 1))], { time: [4, 4] }),
      m([q(N("E", 4)), q(N("F", 4)), q(N("F", 4, 1)), q(N("G", 4))]),
      m([q(N("G", 4, 1)), q(N("A", 4)), q(N("A", 4, 1)), q(N("B", 4))]),
    ],
  },
  {
    ...base,
    name: "grand-staff-long",
    measuresPerSystem: 4,
    measures: [
      m([q(N("C", 5)), e(N("D", 5)), e(N("E", 5)), h(N("F", 5)), bass(h(CH(N("C", 3), N("E", 3)))), bass(h(CH(N("G", 2), N("B", 2))))], {
        time: [4, 4],
        clefs: { treble: "treble", bass: "bass" },
      }),
      m([q(N("G", 5)), q(N("A", 5)), q(N("B", 5)), q(N("C", 6)), bass(q(CH(N("A", 2), N("C", 3)))), bass(q(CH(N("F", 2), N("A", 2)))), bass(h(CH(N("C", 3), N("E", 3))))]),
      m([h(N("E", 5)), q(N("D", 5)), q(N("C", 5)), bass(h(CH(N("G", 2), N("B", 2)))), bass(h(CH(N("C", 3), N("E", 3))))]),
      m([w(CH(N("D", 5), N("F", 5))), bass(w(CH(N("G", 2), N("B", 2))))]),
      m([q(N("C", 5)), q(N("B", 4)), q(N("A", 4)), q(N("G", 4)), bass(q(N("C", 3))), bass(q(N("E", 3))), bass(q(N("G", 3))), bass(q(N("C", 3)))]),
      m([h(N("F", 4)), h(N("A", 4)), bass(h(N("F", 3))), bass(h(N("C", 3)))]),
      m([q(N("G", 4)), q(N("E", 4)), q(N("C", 4)), q(N("E", 4)), bass(h(CH(N("C", 3), N("G", 3)))), bass(h(CH(N("C", 3), N("E", 3))))]),
      m([w(N("C", 4)), bass(w(CH(N("C", 3), N("E", 3), N("G", 3))))]),
    ],
  },
  {
    ...base,
    name: "ties-within-and-across-bars",
    renderer: "verovio",
    measuresPerSystem: 3,
    measures: [
      m(
        [
          q(N("C", 4)),
          { notes: [N("E", 4)], duration: "h", tie: "start" },
          { notes: [N("E", 4)], duration: "q", tie: "stop" },
        ],
        { time: [4, 4] },
      ),
      m([q(N("F", 4)), q(N("G", 4)), { notes: [N("A", 4)], duration: "h", tie: "start" }]),
      m([{ notes: [N("A", 4)], duration: "w", tie: "stop" }]),
      m([q(N("B", 4)), q(N("A", 4)), q(N("G", 4)), q(N("F", 4))]),
    ],
  },
  {
    ...base,
    name: "ties-chord",
    renderer: "verovio",
    measuresPerSystem: 2,
    measures: [
      m([{ notes: CH(N("C", 4), N("E", 4), N("G", 4)), duration: "h", tie: "start" }, h(CH(N("D", 4), N("F", 4), N("A", 4)))], {
        time: [4, 4],
      }),
      m([{ notes: CH(N("C", 4), N("E", 4), N("G", 4)), duration: "w", tie: "stop" }]),
      m([q(CH(N("G", 4), N("B", 4), N("D", 5))), q(CH(N("F", 4), N("A", 4), N("C", 5))), h(CH(N("E", 4), N("G", 4), N("B", 4)))]),
    ],
  },
  {
    ...base,
    name: "triplets",
    renderer: "verovio",
    measuresPerSystem: 2,
    measures: [
      m(
        [
          q(N("C", 4)),
          { notes: [N("E", 4)], duration: "8", tuplet: { actual: 3, normal: 2, start: true } },
          { notes: [N("F", 4)], duration: "8", tuplet: { actual: 3, normal: 2 } },
          { notes: [N("G", 4)], duration: "8", tuplet: { actual: 3, normal: 2, stop: true } },
          h(N("G", 4)),
        ],
        { time: [4, 4] },
      ),
      m([
        { notes: [N("C", 5)], duration: "8", tuplet: { actual: 3, normal: 2, start: true } },
        { notes: [N("B", 4)], duration: "8", tuplet: { actual: 3, normal: 2 } },
        { notes: [N("A", 4)], duration: "8", tuplet: { actual: 3, normal: 2, stop: true } },
        { notes: [N("G", 4)], duration: "8", tuplet: { actual: 3, normal: 2, start: true } },
        { notes: [N("F", 4)], duration: "8", tuplet: { actual: 3, normal: 2 } },
        { notes: [N("E", 4)], duration: "8", tuplet: { actual: 3, normal: 2, stop: true } },
        h(N("D", 4)),
      ]),
    ],
  },

  {
    ...base,
    name: "two-voices-one-staff",
    renderer: "verovio",
    measuresPerSystem: 2,
    measures: [
      m([q(N("C", 5)), q(N("D", 5)), q(N("E", 5)), q(N("F", 5)), { notes: [N("C", 4)], duration: "w", voice: 2 }], {
        time: [4, 4],
      }),
      m([
        q(N("G", 5)),
        q(N("F", 5)),
        q(N("E", 5)),
        q(N("D", 5)),
        { notes: [N("A", 3)], duration: "h", voice: 2 },
        { notes: [N("B", 3)], duration: "h", voice: 2 },
      ]),
    ],
  },
];
