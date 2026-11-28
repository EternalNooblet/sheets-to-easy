import { useEffect, useRef } from "react";
import {
  Accidental,
  Barline,
  Beam,
  Dot,
  Formatter,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  Voice,
} from "vexflow";
import type { Measure, Score } from "../lib/score";
import { vexDuration, vexKey, vexKeySignature } from "../lib/score";

type RestValue = { quarters: number; duration: string; dots: number };

const REST_VALUES: RestValue[] = [
  { quarters: 4, duration: "w", dots: 0 },
  { quarters: 3, duration: "h", dots: 1 },
  { quarters: 2, duration: "h", dots: 0 },
  { quarters: 1.5, duration: "q", dots: 1 },
  { quarters: 1, duration: "q", dots: 0 },
  { quarters: 0.75, duration: "8", dots: 1 },
  { quarters: 0.5, duration: "8", dots: 0 },
  { quarters: 0.375, duration: "16", dots: 1 },
  { quarters: 0.25, duration: "16", dots: 0 },
  { quarters: 0.125, duration: "32", dots: 0 },
];

function restsFor(gap: number): RestValue[] {
  const result: RestValue[] = [];
  let left = gap;
  let guard = 0;
  while (left > 0.06 && guard < 12) {
    const value = REST_VALUES.find((item) => item.quarters <= left + 0.06);
    if (!value) break;
    result.push(value);
    left -= value.quarters;
    guard += 1;
  }
  return result;
}

function makeRest(duration: string, dots: number, clef: string): StaveNote {
  const rest = new StaveNote({ keys: ["b/4"], duration: `${duration}r`, clef });
  if (dots > 0) {
    try {
      Dot.buildAndAttach([rest], { all: true });
    } catch {
      /* a dotted rest is cosmetic */
    }
  }
  return rest;
}

function buildVoice(
  measure: Measure,
  staff: number,
  voiceNumber: number,
  clef: "treble" | "bass" | "alto",
): Voice | null {
  const events = measure.events
    .filter((event) => event.staff === staff && event.voice === voiceNumber && !event.rest && event.pitches.length)
    .sort((a, b) => a.onset - b.onset);
  if (!events.length) return null;

  const measureLength = (measure.beats * 4) / measure.beatType;
  const notes: StaveNote[] = [];
  let cursor = 0;

  for (const event of events) {
    if (event.onset > cursor + 0.05) {
      for (const rest of restsFor(event.onset - cursor)) {
        notes.push(makeRest(rest.duration, rest.dots, clef));
      }
    }
    const keys = [...event.pitches]
      .sort((a, b) => a.midi - b.midi)
      .map((pitch) => vexKey(pitch));
    const base = vexDuration(event.duration, event.type);
    if (!keys.length) continue;
    const note = new StaveNote({ keys, duration: base.duration, clef, auto_stem: true });
    const dots = Math.min(2, Math.max(0, event.dots || base.dots));
    if (dots > 0) {
      try {
        Dot.buildAndAttach([note], { all: true });
      } catch {
        /* ignore unsupported dot spacing */
      }
    }
    notes.push(note);
    cursor = Math.max(cursor, event.onset + event.duration);
  }

  if (cursor < measureLength - 0.05) {
    for (const rest of restsFor(measureLength - cursor)) {
      notes.push(makeRest(rest.duration, rest.dots, clef));
    }
  }
  if (!notes.length) return null;

  const voice = new Voice({ num_beats: measure.beats, beat_value: measure.beatType });
  voice.setMode(Voice.Mode.SOFT);
  try {
    voice.addTickables(notes);
  } catch {
    return null;
  }
  return voice;
}

export function SheetMusic({
  score,
  measures,
  width = 1080,
  className = "",
}: {
  score: Score;
  measures?: Measure[];
  width?: number;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    const list = measures ?? score.measures;
    const singleStaff = list.length > 0 && list.every((measure) => measure.events.every((event) => event.staff === 1));
    const perSystem = Math.max(1, Math.min(4, Math.floor((width - 70) / 205)));
    const systems: Measure[][] = [];
    for (let i = 0; i < list.length; i += perSystem) {
      systems.push(list.slice(i, i + perSystem));
    }
    const systemHeight = singleStaff ? 116 : 188;
    const totalHeight = 50 + Math.max(1, systems.length) * systemHeight;

    host.innerHTML = "";
    let renderer: Renderer;
    try {
      renderer = new Renderer(host, Renderer.Backends.SVG);
      renderer.resize(width, totalHeight);
    } catch {
      return;
    }
    const ctx = renderer.getContext();
    ctx.setFillStyle("#2b2721");
    ctx.setStrokeStyle("#2b2721");

    const marginX = 14;
    const usable = width - marginX * 2;

    systems.forEach((system, systemIndex) => {
      const y = 34 + systemIndex * systemHeight;
      const measureWidth = usable / Math.max(1, system.length);
      let previousKey: number | null = null;

      const renders: Array<{
        measure: Measure;
        width: number;
        voices: Voice[];
        entries: Array<{ voice: Voice; stave: Stave }>;
      }> = [];

      system.forEach((measure, measureIndex) => {
        const x = marginX + measureIndex * measureWidth;
        const treble = new Stave(x, y, measureWidth);
        const bass = singleStaff ? null : new Stave(x, y + 94, measureWidth);
        if (measureIndex > 0) {
          treble.setBegBarType(Barline.type.NONE);
          bass?.setBegBarType(Barline.type.NONE);
        }
        const trebleClef = measure.clefs[1] ?? "treble";
        const bassClef = measure.clefs[2] ?? "bass";

        if (measureIndex === 0) {
          treble.addClef(trebleClef);
          bass?.addClef(bassClef);
          if (previousKey === null || measure.keyFifths !== previousKey) {
            treble.addKeySignature(vexKeySignature(measure.keyFifths));
            bass?.addKeySignature(vexKeySignature(measure.keyFifths));
          }
          previousKey = measure.keyFifths;
          if (systemIndex === 0) {
            const time = `${measure.beats}/${measure.beatType}`;
            treble.addTimeSignature(time);
            bass?.addTimeSignature(time);
          }
        } else {
          if (measure.clefs[1] && measure.clefs[1] !== (system[measureIndex - 1].clefs[1] ?? "treble")) {
            treble.addClef(measure.clefs[1]);
          }
          if (bass && measure.clefs[2] && measure.clefs[2] !== (system[measureIndex - 1].clefs[2] ?? "bass")) {
            bass.addClef(measure.clefs[2]);
          }
          if (measure.keyFifths !== system[measureIndex - 1].keyFifths) {
            treble.addKeySignature(vexKeySignature(measure.keyFifths));
            bass?.addKeySignature(vexKeySignature(measure.keyFifths));
          }
        }

        treble.setContext(ctx).draw();
        bass?.setContext(ctx).draw();

        if (measureIndex === 0 && bass) {
          try {
            const brace = new StaveConnector(treble, bass);
            brace.setType(StaveConnector.type.BRACE);
            brace.setContext(ctx).draw();
            const line = new StaveConnector(treble, bass);
            line.setType(StaveConnector.type.SINGLE_LEFT);
            line.setContext(ctx).draw();
          } catch {
            /* connector is decorative */
          }
        }

        try {
          ctx.save();
          ctx.setFont("Arial", 10, "");
          ctx.setFillStyle("#9a8f7d");
          ctx.fillText(measure.number, x + 6, y - 8);
          ctx.restore();
        } catch {
          /* measure number is optional */
        }

        const voices: Voice[] = [];
        const entries: Array<{ voice: Voice; stave: Stave }> = [];
        for (const staff of singleStaff ? [1] : [1, 2]) {
          const clef = staff === 1 ? trebleClef : bassClef;
          const stave = staff === 1 ? treble : bass;
          if (!stave) continue;
          const voiceNumbers = [
            ...new Set(
              measure.events
                .filter((event) => event.staff === staff && !event.rest)
                .map((event) => event.voice),
            ),
          ]
            .sort((a, b) => a - b)
            .slice(0, 3);
          for (const voiceNumber of voiceNumbers) {
            const voice = buildVoice(measure, staff, voiceNumber, clef);
            if (!voice) continue;
            voices.push(voice);
            entries.push({ voice, stave });
          }
        }
        renders.push({ measure, width: measureWidth, voices, entries });
      });

      for (const render of renders) {
        if (!render.voices.length) continue;
        const staveVoices = new Map<Stave, Voice[]>();
        for (const entry of render.entries) {
          const group = staveVoices.get(entry.stave) ?? [];
          group.push(entry.voice);
          staveVoices.set(entry.stave, group);
        }
        for (const [, voices] of staveVoices) {
          try {
            Accidental.applyAccidentals(voices, vexKeySignature(render.measure.keyFifths));
          } catch {
            /* accidentals are best-effort */
          }
        }
        try {
          const formatter = new Formatter();
          formatter.joinVoices(render.voices);
          formatter.format(render.voices, render.width - 46);
        } catch {
          /* SOFT voices normally format cleanly */
        }
        for (const entry of render.entries) {
          try {
            entry.voice.draw(ctx, entry.stave);
          } catch {
            /* one unreadable voice should not blank the page */
          }
        }
        for (const entry of render.entries) {
          try {
            for (const beam of Beam.applyAndGetBeams(entry.voice)) {
              beam.setContext(ctx).draw();
            }
          } catch {
            /* beams are optional */
          }
        }
      }
    });
  }, [score, measures, width]);

  return (
    <div
      ref={container}
      className={`sheet-render ${className}`}
      style={{ width: "100%", maxWidth: width, lineHeight: 0 }}
      aria-label="Sheet music drawn from the notes that were read"
    />
  );
}
