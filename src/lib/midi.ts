import { measureQuarters } from "./chartLayout";
import type { ChartMeasure, Hand } from "./fingering";
import type { Score } from "./score";

/** Ticks per quarter note. 480 is the common DAW default and divides 16ths. */
export const MIDI_TICKS_PER_QUARTER = 480;

/** Matches the practice tempo used by playback so the file sounds like the app. */
export const MIDI_TEMPO_BPM = 88;

type MidiNote = {
  tick: number;
  duration: number;
  midi: number;
  velocity: number;
};

type TimedEvent = {
  tick: number;
  order: number;
  data: number[];
};

function pushVarLen(bytes: number[], value: number): void {
  let buffer = Math.max(0, Math.round(value)) & 0x7f;
  let rest = Math.floor(value / 128);
  while (rest > 0) {
    buffer <<= 8;
    buffer |= (rest & 0x7f) | 0x80;
    rest = Math.floor(rest / 128);
  }
  for (;;) {
    bytes.push(buffer & 0xff);
    if (buffer & 0x80) buffer >>= 8;
    else break;
  }
}

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function ascii(text: string): number[] {
  const bytes: number[] = [];
  for (let index = 0; index < text.length; index += 1) bytes.push(text.charCodeAt(index) & 0x7f);
  return bytes;
}

function textBytes(text: string): number[] {
  return [...new TextEncoder().encode(text)];
}

/** A meta event: 0xFF, type, variable length, payload. */
function meta(type: number, payload: number[]): number[] {
  const bytes = [0xff, type];
  pushVarLen(bytes, payload.length);
  bytes.push(...payload);
  return bytes;
}

function trackChunk(events: TimedEvent[]): number[] {
  const ordered = events
    .map((event, index) => ({ ...event, sequence: index }))
    .sort((a, b) => a.tick - b.tick || a.order - b.order || a.sequence - b.sequence);

  const body: number[] = [];
  let previous = 0;
  for (const event of ordered) {
    pushVarLen(body, Math.max(0, event.tick - previous));
    body.push(...event.data);
    previous = event.tick;
  }
  // End of track, at the final event time.
  pushVarLen(body, 0);
  body.push(0xff, 0x2f, 0x00);

  return [...ascii("MTrk"), ...u32(body.length), ...body];
}

function noteEvents(notes: MidiNote[], channel: number): TimedEvent[] {
  const events: TimedEvent[] = [];
  const active = new Map<number, { start: number; end: number }>();

  const sorted = [...notes].sort((a, b) => a.tick - b.tick || a.midi - b.midi);
  const spans: Array<{ start: number; end: number; midi: number; velocity: number }> = [];

  for (const note of sorted) {
    const midi = Math.max(0, Math.min(127, Math.round(note.midi)));
    const start = Math.max(0, Math.round(note.tick));
    const end = Math.max(start + 1, start + Math.round(note.duration));
    const previous = active.get(midi);
    // A re-struck key needs the old note released before the new one starts.
    if (previous && previous.end > start) previous.end = Math.max(previous.start + 1, start);
    const span = { start, end, midi, velocity: Math.max(1, Math.min(127, Math.round(note.velocity))) };
    active.set(midi, span);
    spans.push(span);
  }

  for (const span of spans) {
    events.push({
      tick: span.start,
      order: 2,
      data: [0x90 | channel, span.midi, span.velocity],
    });
    events.push({
      tick: span.end,
      order: 0,
      data: [0x80 | channel, span.midi, 0],
    });
  }
  return events;
}

function conductorTrack(score: Score, charts: ChartMeasure[]): number[] {
  const events: TimedEvent[] = [];
  const title = score.title.trim() || "Untitled score";
  const trackName = score.composer ? `${title} - ${score.composer}` : title;

  events.push({ tick: 0, order: 0, data: meta(0x03, textBytes(trackName)) });
  events.push({ tick: 0, order: 1, data: meta(0x01, textBytes("Exported by Sheets to Easy")) });

  const microseconds = Math.round(60_000_000 / MIDI_TEMPO_BPM);
  events.push({
    tick: 0,
    order: 1,
    data: meta(0x51, [
      (microseconds >>> 16) & 0xff,
      (microseconds >>> 8) & 0xff,
      microseconds & 0xff,
    ]),
  });

  const beats = Math.max(1, Math.min(255, Math.round(score.time.beats)));
  const beatType = score.time.beatType > 0 ? score.time.beatType : 4;
  const beatPower = Math.max(0, Math.min(7, Math.round(Math.log2(beatType))));
  events.push({
    tick: 0,
    order: 1,
    data: meta(0x58, [beats, beatPower, 24, 8]),
  });

  const fifths = Math.max(-7, Math.min(7, Math.round(score.keyFifths)));
  events.push({ tick: 0, order: 1, data: meta(0x59, [fifths & 0xff, 0]) });

  let cursor = 0;
  for (const chart of charts) {
    const tick = Math.round(cursor * MIDI_TICKS_PER_QUARTER);
    events.push({
      tick,
      order: 1,
      data: meta(0x06, textBytes(`Measure ${chart.measure.number}`)),
    });
    cursor += measureQuarters(chart.measure);
  }

  return trackChunk(events);
}

function handTrack(name: string, channel: number, notes: MidiNote[]): number[] {
  const events: TimedEvent[] = [
    { tick: 0, order: 0, data: meta(0x03, textBytes(name)) },
    // Acoustic Grand Piano on this channel.
    { tick: 0, order: 1, data: [0xc0 | channel, 0] },
    ...noteEvents(notes, channel),
  ];
  return trackChunk(events);
}

/**
 * A Standard MIDI File (format 1) of the recognised notes: a conductor track
 * with tempo, time and key signature plus measure markers, then one piano
 * track per hand. Durations and onsets follow the same timeline as playback.
 */
export function buildMidiFile(score: Score, charts: ChartMeasure[]): Uint8Array {
  const notesByHand: Record<Hand, MidiNote[]> = { left: [], right: [] };
  let cursor = 0;

  for (const chart of charts) {
    for (const event of chart.events) {
      if (!event.notes.length) continue;
      const start = Math.round((cursor + event.onset) * MIDI_TICKS_PER_QUARTER);
      const duration = Math.max(1, Math.round(event.duration * MIDI_TICKS_PER_QUARTER));
      for (const note of event.notes) {
        notesByHand[event.hand].push({
          tick: start,
          duration,
          midi: note.pitch.midi,
          velocity: event.hand === "left" ? 84 : 108,
        });
      }
    }
    cursor += measureQuarters(chart.measure);
  }

  const tracks = [
    conductorTrack(score, charts),
    handTrack("Right hand", 0, notesByHand.right),
    handTrack("Left hand", 1, notesByHand.left),
  ];

  const header = [
    ...ascii("MThd"),
    ...u32(6),
    0x00,
    0x01, // format 1
    (tracks.length >>> 8) & 0xff,
    tracks.length & 0xff,
    (MIDI_TICKS_PER_QUARTER >>> 8) & 0xff,
    MIDI_TICKS_PER_QUARTER & 0xff,
  ];

  return new Uint8Array([...header, ...tracks.flat()]);
}
