import {
  keySignatureAt,
  measuresOf,
  spellPitch,
  type Note as TabNote,
  type Score as TabScore,
} from "../vendor/tabscribe/core";
import { imageToCanvas } from "../vendor/tabscribe/omr/image";
import { renderPdfPages } from "../vendor/tabscribe/omr/pdf";
import { recognizeScore } from "../vendor/tabscribe/omr";
import type { Measure, NoteEvent, Pitch, Score } from "./score";

export type SheetKind = "pdf" | "image";

export type OmrProgress = (progress: { stage: string; fraction: number; page?: number }) => void;

const MAX_PAGES = 12;

/** Sniff the first bytes of a file so URLs and pasted blobs work without a filename. */
export function detectSheetKind(bytes: Uint8Array): SheetKind | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "pdf";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image";
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return "image";
  if ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a) || (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00)) {
    return "image";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image";
  }
  return null;
}

/**
 * Read a PDF or image entirely in the browser: render pages, run the TabScribe
 * OMR engine in a Web Worker, then translate its score into this app's model.
 */
export async function recognizeSheet(
  blob: Blob,
  name: string,
  kind: SheetKind,
  onProgress?: OmrProgress,
): Promise<Score> {
  let canvases: HTMLCanvasElement[];
  if (kind === "pdf") {
    onProgress?.({ stage: "Opening the PDF…", fraction: 0 });
    canvases = await renderPdfPages(await blob.arrayBuffer(), 2.5);
  } else {
    onProgress?.({ stage: "Opening the image…", fraction: 0 });
    canvases = [await imageToCanvas(blob)];
  }
  if (!canvases.length) throw new Error("That file has no pages to read.");
  if (canvases.length > MAX_PAGES) canvases = canvases.slice(0, MAX_PAGES);

  const tabScore = await recognizeScore(canvases, {
    instrument: "concert",
    onProgress: (progress) => onProgress?.(progress),
  });
  return toAppScore(tabScore, kind, name);
}

const NOTE_VALUES: Array<[quarters: number, type: string, dots: number]> = [
  [4, "whole", 0],
  [3, "half", 1],
  [2, "half", 0],
  [1.5, "quarter", 1],
  [1, "quarter", 0],
  [0.75, "eighth", 1],
  [0.5, "eighth", 0],
  [0.375, "16th", 1],
  [0.25, "16th", 0],
  [0.125, "32nd", 0],
  [0.0625, "64th", 0],
];

function valueFor(quarters: number): { type: string; dots: number } {
  let best = NOTE_VALUES[0];
  for (const candidate of NOTE_VALUES) {
    if (Math.abs(candidate[0] - quarters) < Math.abs(best[0] - quarters)) best = candidate;
  }
  return { type: best[1], dots: best[2] };
}

function titleFromName(name: string): string {
  const base = name
    .split("/")
    .pop()!
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!base) return "Your sheet music";
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function toPitch(note: TabNote, tab: TabScore): Pitch {
  const spelling = note.spelling ?? spellPitch(note.pitch, keySignatureAt(tab, note.start));
  const symbol = spelling.alter === 1 ? "♯" : spelling.alter === -1 ? "♭" : spelling.alter === 2 ? "𝄪" : spelling.alter === -2 ? "𝄫" : "";
  return {
    step: spelling.step,
    alter: spelling.alter,
    octave: spelling.octave,
    midi: note.pitch,
    name: `${spelling.step}${symbol}${spelling.octave}`,
  };
}

/** Translate TabScribe's tick-based score into the measure/chart model this app renders. */
function toAppScore(tab: TabScore, kind: SheetKind, name: string): Score {
  const track = tab.tracks.find((candidate) => candidate.notes.length > 0);
  const notes = track ? [...track.notes].sort((a, b) => a.start - b.start) : [];
  if (!notes.length) throw new Error("No notes were found in that sheet music.");

  const ppq = tab.ppq || 480;
  const staves = notes.some((note) => note.voice >= 1) ? 2 : 1;
  const measuresMeta = measuresOf(tab);

  const measures: Measure[] = measuresMeta.map((meta) => {
    const groups = new Map<string, { voice: number; onset: number; duration: number; notes: TabNote[] }>();
    for (const note of notes) {
      const end = note.start + note.duration;
      if (end <= meta.startTick || note.start >= meta.endTick) continue;
      const start = Math.max(note.start, meta.startTick);
      const stop = Math.min(end, meta.endTick);
      if (stop <= start) continue;
      const onset = (start - meta.startTick) / ppq;
      const duration = (stop - start) / ppq;
      const key = `${note.voice}|${onset.toFixed(3)}|${duration.toFixed(3)}`;
      const group = groups.get(key);
      if (group) group.notes.push(note);
      else groups.set(key, { voice: note.voice, onset, duration, notes: [note] });
    }

    const events: NoteEvent[] = [];
    for (const group of groups.values()) {
      const value = valueFor(group.duration);
      const pitches = group.notes.map((note) => toPitch(note, tab)).sort((a, b) => a.midi - b.midi);
      events.push({
        onset: group.onset,
        duration: group.duration,
        staff: staves >= 2 && group.voice >= 1 ? 2 : 1,
        voice: group.voice + 1,
        pitches,
        rest: false,
        type: value.type,
        dots: value.dots,
        accidental: null,
        tieStop: false,
        tieStart: false,
      });
    }
    events.sort((a, b) => a.onset - b.onset || a.staff - b.staff || (a.pitches[0]?.midi ?? 0) - (b.pitches[0]?.midi ?? 0));

    const key = keySignatureAt(tab, meta.startTick);
    const average = events.length
      ? events.reduce((sum, event) => sum + event.pitches.reduce((inner, pitch) => inner + pitch.midi, 0) / event.pitches.length, 0) / events.length
      : 60;
    const clefs: Measure["clefs"] = staves >= 2 ? { 1: "treble", 2: "bass" } : { 1: average < 55 ? "bass" : "treble" };

    return {
      number: String(meta.index + 1),
      index: meta.index,
      events,
      beats: meta.timeSignature.numerator,
      beatType: meta.timeSignature.denominator,
      divisions: ppq,
      keyFifths: key.fifths,
      clefs,
    };
  });

  const first = measures[0];
  const warnings = Array.isArray(tab.meta.warnings) ? tab.meta.warnings.filter((warning): warning is string => typeof warning === "string") : [];

  return {
    title: typeof tab.meta.title === "string" && tab.meta.title.trim() ? tab.meta.title.trim() : titleFromName(name),
    composer: typeof tab.meta.composer === "string" && tab.meta.composer.trim() ? tab.meta.composer.trim() : null,
    keyFifths: first ? first.keyFifths : 0,
    time: first ? { beats: first.beats, beatType: first.beatType } : { beats: 4, beatType: 4 },
    staves,
    divisions: ppq,
    measures,
    noteCount: notes.length,
    source: { kind, name },
    warnings,
  };
}
