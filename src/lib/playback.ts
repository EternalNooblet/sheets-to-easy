import type { ChartMeasure, Hand } from "./fingering";
import { measureQuarters } from "./chartLayout";
import { getPreset, startVoice, type SynthPresetId } from "./synth";

/** Comfortable practice tempo for the finger charts. */
export const TEMPO_BPM = 88;

const SECONDS_PER_QUARTER = 60 / TEMPO_BPM;
const SCHEDULE_INTERVAL_MS = 80;
const SCHEDULE_LOOKAHEAD = 0.45;

export type TimelineBar = {
  /** Start of the chord, in seconds from the top of the piece. */
  start: number;
  duration: number;
  hand: Hand;
};

export type TimelineNote = {
  start: number;
  duration: number;
  midi: number;
  velocity: number;
};

export type TimelineMark = {
  start: number;
  measureNumber: string;
};

export type Timeline = {
  bars: TimelineBar[];
  notes: TimelineNote[];
  marks: TimelineMark[];
  totalSeconds: number;
};

export function buildTimeline(charts: ChartMeasure[]): Timeline {
  const bars: TimelineBar[] = [];
  const notes: TimelineNote[] = [];
  const marks: TimelineMark[] = [];
  let cursor = 0;

  for (const chart of charts) {
    const quarters = measureQuarters(chart.measure);
    const measureStart = cursor * SECONDS_PER_QUARTER;
    marks.push({ start: measureStart, measureNumber: chart.measure.number });

    for (const event of chart.events) {
      if (!event.notes.length) continue;
      const start = (cursor + event.onset) * SECONDS_PER_QUARTER;
      const duration = Math.max(0.1, event.duration * SECONDS_PER_QUARTER * 0.96);
      bars.push({ start, duration, hand: event.hand });
      for (const note of event.notes) {
        notes.push({
          start,
          duration,
          midi: note.pitch.midi,
          velocity: event.hand === "left" ? 0.66 : 0.85,
        });
      }
    }

    cursor += quarters;
  }

  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  bars.sort((a, b) => a.start - b.start);

  return {
    bars,
    notes,
    marks,
    totalSeconds: Math.max(0, cursor * SECONDS_PER_QUARTER),
  };
}

/**
 * Transport for the extracted notes. The AudioContext is created lazily on the
 * first play so browsers keep it unlocked by the click that started it.
 */
export class PlaybackEngine {
  /** Length of the piece in seconds. */
  readonly total: number;

  private readonly notes: TimelineNote[];
  private ctx: AudioContext | null = null;
  private output: GainNode | null = null;
  private voices = new Set<() => void>();
  private timer: number | null = null;
  private presetId: SynthPresetId = "piano";

  /** Timeline position that pairs with `anchorTime`. */
  private anchor = 0;
  private anchorTime = 0;
  private active = false;
  private index = 0;

  constructor(notes: TimelineNote[], total: number) {
    this.notes = notes;
    this.total = total;
  }

  setPreset(id: SynthPresetId): void {
    this.presetId = id;
  }

  get playing(): boolean {
    return this.active;
  }

  /** Seconds from the top of the piece, clamped to the piece length. */
  get position(): number {
    if (!this.active || !this.ctx) return this.anchor;
    const elapsed = Math.max(0, this.ctx.currentTime - this.anchorTime);
    return Math.min(this.total, this.anchor + elapsed);
  }

  play(from = this.anchor): void {
    const ctx = this.context();
    void ctx.resume().catch(() => undefined);
    const start = from >= this.total - 0.05 ? 0 : Math.max(0, from);
    this.silence();
    this.anchor = start;
    this.anchorTime = ctx.currentTime + 0.04;
    this.active = true;
    this.index = this.firstAudibleIndex(start);
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), SCHEDULE_INTERVAL_MS);
  }

  pause(): void {
    if (!this.active) return;
    const position = this.position;
    this.stopTransport();
    this.silence();
    this.anchor = position;
  }

  seek(position: number): void {
    const next = Math.max(0, Math.min(this.total, position));
    if (!this.active || !this.ctx) {
      this.anchor = next;
      return;
    }
    this.silence();
    this.anchor = next;
    this.anchorTime = this.ctx.currentTime + 0.03;
    this.index = this.firstAudibleIndex(next);
    this.schedule();
  }

  dispose(): void {
    this.stopTransport();
    this.silence();
    const ctx = this.ctx;
    this.ctx = null;
    this.output = null;
    if (ctx) void ctx.close().catch(() => undefined);
  }

  private context(): AudioContext {
    if (this.ctx) return this.ctx;

    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error("This browser does not support Web Audio playback.");

    const ctx = new Ctor();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.22;

    const output = ctx.createGain();
    output.gain.value = 0.9;
    output.connect(compressor);
    compressor.connect(ctx.destination);

    this.ctx = ctx;
    this.output = output;
    return ctx;
  }

  private stopTransport(): void {
    this.active = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private silence(): void {
    for (const stop of this.voices) stop();
    this.voices.clear();
  }

  private firstAudibleIndex(position: number): number {
    let index = 0;
    while (index < this.notes.length && this.notes[index].start + this.notes[index].duration <= position) {
      index += 1;
    }
    return index;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!this.active || !ctx || !this.output) return;

    const position = this.position;
    const horizon = position + SCHEDULE_LOOKAHEAD;
    const preset = getPreset(this.presetId);

    while (this.index < this.notes.length) {
      const note = this.notes[this.index];
      if (note.start > horizon) break;
      this.index += 1;
      if (note.start + note.duration <= position + 0.001) continue;

      // A seek can land inside a note; play what is left of it.
      const elapsed = Math.max(0, position - note.start);
      const duration = Math.max(0.06, note.duration - elapsed);
      const when = this.anchorTime + Math.max(0, note.start - this.anchor);
      let voice: () => void = () => undefined;
      voice = startVoice(
        ctx,
        this.output,
        preset,
        note.midi,
        note.velocity,
        when,
        duration,
        () => this.voices.delete(voice),
      );
      this.voices.add(voice);
    }

    if (this.index >= this.notes.length && position >= this.total - 0.02) {
      // Let the final chord ring out instead of clipping it.
      this.stopTransport();
      this.anchor = this.total;
    }
  }
}
