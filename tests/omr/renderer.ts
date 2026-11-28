// Renderer entry for the OMR accuracy harness.
// Runs inside a Playwright page. Draws a known note sequence with VexFlow
// (the same engraver the app uses) into an SVG that the harness screenshots.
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

type PitchSpec = { step: string; octave: number; alter?: number; natural?: boolean };

type EventSpec = {
  notes?: PitchSpec[];
  rest?: boolean;
  duration: "w" | "h" | "q" | "8" | "16" | "32";
  dots?: number;
};

type MeasureSpec = {
  number: string;
  time?: [number, number];
  keyFifths?: number;
  clefs?: { treble?: string; bass?: string };
  events: EventSpec[];
};

type ScoreSpec = {
  width: number;
  measuresPerSystem: number;
  marginX?: number;
  scale?: number;
  measures: MeasureSpec[];
};

const KEY_NAMES = [
  "C",
  "F",
  "Bb",
  "Eb",
  "Ab",
  "Db",
  "Gb",
  "Cb",
];

function keyName(fifths: number): string {
  if (fifths >= 0) return ["C", "G", "D", "A", "E", "B", "F#", "C#"][fifths] ?? "C";
  return ["C", "F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb"][-fifths] ?? "C";
}

function vexKey(pitch: PitchSpec): string {
  const suffix = pitch.alter === 1 ? "#" : pitch.alter === -1 ? "b" : "";
  return `${pitch.step.toLowerCase()}${suffix}/${pitch.octave}`;
}

const SHARP_ORDER = ["F", "C", "G", "D", "A", "E", "B"];
const FLAT_ORDER = ["B", "E", "A", "D", "G", "C", "F"];

/** The accidental the key signature already supplies for a step. */
function keyAlter(step: string, fifths: number): number {
  if (fifths > 0 && SHARP_ORDER.slice(0, fifths).includes(step)) return 1;
  if (fifths < 0 && FLAT_ORDER.slice(0, -fifths).includes(step)) return -1;
  return 0;
}

function makeNote(event: EventSpec, clef: string, fifths: number): StaveNote | null {
  if (event.rest || !event.notes?.length) {
    const rest = new StaveNote({ keys: ["b/4"], duration: `${event.duration}r`, clef });
    if (event.dots) Dot.buildAndAttach([rest], { all: true });
    return rest;
  }
  const note = new StaveNote({
    keys: event.notes.map(vexKey),
    duration: event.duration,
    clef,
    auto_stem: true,
  });
  event.notes.forEach((pitch, index) => {
    // Only print a sign when the key signature does not already say it. A
    // natural flag always needs its sign: it cancels an earlier accidental.
    const existing = pitch.step ? keyAlter(pitch.step, fifths) : 0;
    const wanted = pitch.alter ?? 0;
    if (pitch.natural) {
      note.addModifier(new Accidental("n"), index);
      return;
    }
    if (wanted === existing) return;
    if (wanted === 1) note.addModifier(new Accidental("#"), index);
    else if (wanted === -1) note.addModifier(new Accidental("b"), index);
    else if (wanted === 0) note.addModifier(new Accidental("n"), index);
  });
  if (event.dots) Dot.buildAndAttach([note], { all: true });
  return note;
}

function draw(spec: ScoreSpec): void {
  const host = document.getElementById("score") as HTMLDivElement;
  host.innerHTML = "";
  const scale = spec.scale ?? 1;
  const marginX = spec.marginX ?? 24;
  const grand = spec.measures.some((m) => m.clefs?.bass);
  const perSystem = spec.measuresPerSystem;
  const systems: MeasureSpec[][] = [];
  for (let i = 0; i < spec.measures.length; i += perSystem) {
    systems.push(spec.measures.slice(i, i + perSystem));
  }
  const systemHeight = grand ? 260 : 150;
  const width = spec.width;
  const height = Math.ceil(60 + systems.length * systemHeight);
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  renderer.resize(width, height);
  const ctx = renderer.getContext();
  ctx.setFillStyle("#000000");
  ctx.setStrokeStyle("#000000");

  const usable = width - marginX * 2;
  let previousKey: number | null = null;
  let activeTreble = "treble";
  let activeBass = "bass";

  systems.forEach((system, systemIndex) => {
    const y = 40 + systemIndex * systemHeight;
    const measureWidth = usable / system.length;
    const rendered: Array<{ stave: Stave; bass?: Stave; notes: StaveNote[]; entries: Array<{ voice: Voice; stave: Stave }> }> = [];

    system.forEach((measure, measureIndex) => {
      const x = marginX + measureIndex * measureWidth;
      const previousTreble = activeTreble;
      const previousBass = activeBass;
      const trebleClef = measure.clefs?.treble ?? activeTreble;
      const bassClef = measure.clefs?.bass ?? activeBass;
      activeTreble = trebleClef;
      activeBass = bassClef;
      const treble = new Stave(x, y, measureWidth);
      const bass = grand ? new Stave(x, y + 116, measureWidth) : undefined;
      if (measureIndex > 0) {
        treble.setBegBarType(Barline.type.NONE);
        bass?.setBegBarType(Barline.type.NONE);
      }
      if (measureIndex === 0) {
        treble.addClef(trebleClef);
        bass?.addClef(bassClef);
        // Key signatures are printed at the start of every line, as on paper.
        const key = measure.keyFifths ?? previousKey ?? 0;
        treble.addKeySignature(keyName(key));
        bass?.addKeySignature(keyName(key));
        previousKey = key;
        if (measure.time) {
          const time = `${measure.time[0]}/${measure.time[1]}`;
          treble.addTimeSignature(time);
          bass?.addTimeSignature(time);
        }
      } else {
        if (trebleClef !== previousTreble) treble.addClef(trebleClef);
        if (bass && bassClef !== previousBass) bass.addClef(bassClef);
        if (measure.keyFifths !== undefined && measure.keyFifths !== previousKey) {
          treble.addKeySignature(keyName(measure.keyFifths));
          bass?.addKeySignature(keyName(measure.keyFifths));
          previousKey = measure.keyFifths;
        }
      }
      treble.setContext(ctx).draw();
      bass?.setContext(ctx).draw();
      if (measureIndex === 0 && bass) {
        const brace = new StaveConnector(treble, bass);
        brace.setType(StaveConnector.type.BRACE);
        brace.setContext(ctx).draw();
        const line = new StaveConnector(treble, bass);
        line.setType(StaveConnector.type.SINGLE_LEFT);
        line.setContext(ctx).draw();
      }
      const voices: Voice[] = [];
      const entries: Array<{ voice: Voice; stave: Stave }> = [];
      const allNotes: StaveNote[] = [];
      const staffs: Array<{ clef: string; stave: Stave; events: EventSpec[] }> = [
        {
          clef: trebleClef,
          stave: treble,
          events: measure.events.filter((event) => !(event as any).staff || (event as any).staff === 1),
        },
      ];
      if (bass) {
        staffs.push({
          clef: bassClef,
          stave: bass,
          events: measure.events.filter((event) => (event as any).staff === 2),
        });
      }
      for (const staff of staffs) {
        if (!staff.events.length) continue;
        const notes = staff.events.map((event) => makeNote(event, staff.clef, previousKey ?? 0)).filter((n): n is StaveNote => n !== null);
        if (!notes.length) continue;
        allNotes.push(...notes);
        const [beats, beatType] = measure.time ?? [4, 4];
        const voice = new Voice({ num_beats: beats, beat_value: beatType });
        voice.setMode(Voice.Mode.SOFT);
        try {
          voice.addTickables(notes);
        } catch {
          continue;
        }
        voices.push(voice);
        entries.push({ voice, stave: staff.stave });
      }
      rendered.push({ stave: treble, bass, notes: allNotes, entries });
    });

    for (const item of rendered) {
      if (!item.entries.length) continue;
      const grouped = new Map<Stave, Voice[]>();
      for (const entry of item.entries) {
        const list = grouped.get(entry.stave) ?? [];
        list.push(entry.voice);
        grouped.set(entry.stave, list);
      }
      for (const [stave, voices] of grouped) {
        const formatter = new Formatter();
        try {
          formatter.joinVoices(voices).format(voices, stave.getNoteEndX() - stave.getNoteStartX() - 10);
        } catch {
          /* skip ties formatting trouble */
        }
        voices.forEach((voice) => voice.draw(ctx, stave));
      }
    }
    try {
      if ((spec as any).beams !== false) {
        for (const item of rendered) {
          for (const entry of item.entries) {
            const notes = (entry.voice.getTickables() as StaveNote[]).filter((note) => !note.isRest());
            if (!notes.length) continue;
            const beams = Beam.generateBeams(notes, { flat_beams: (spec as any).beamStyle === "flat" });
            beams.forEach((beam) => beam.setContext(ctx).draw());
          }
        }
      }
    } catch {
      /* beams are decorative for recognition */
    }
  });
  host.style.width = `${width}px`;
  host.style.height = `${height}px`;
}

(window as any).__renderScore = draw;
(window as any).__ready = true;
