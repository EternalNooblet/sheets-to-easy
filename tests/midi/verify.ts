import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { buildMidiFile, MIDI_TEMPO_BPM, MIDI_TICKS_PER_QUARTER } from "../../src/lib/midi";
import type { ChartMeasure } from "../../src/lib/fingering";
import { midiFor, pitchName, type Measure, type Pitch, type Score } from "../../src/lib/score";

type ParsedEvent = {
  tick: number;
  status: number;
  data: number[];
  metaType?: number;
  metaData?: number[];
};

function readVarLen(data: Uint8Array, start: number): [value: number, next: number] {
  let value = 0;
  let offset = start;
  for (;;) {
    const byte = data[offset++];
    assert.ok(byte !== undefined, "unexpected end of MIDI data in a variable-length value");
    value = (value << 7) | (byte & 0x7f);
    if (!(byte & 0x80)) break;
  }
  return [value, offset];
}

function readAscii(data: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...data.slice(start, start + length));
}

function parseMidi(data: Uint8Array) {
  assert.equal(readAscii(data, 0, 4), "MThd");
  assert.equal(readAscii(data, 4, 4), "\x00\x00\x00\x06", "header length must be 6");
  const format = (data[8] << 8) | data[9];
  const trackCount = (data[10] << 8) | data[11];
  const division = (data[12] << 8) | data[13];
  let offset = 14;
  const tracks: ParsedEvent[][] = [];

  for (let index = 0; index < trackCount; index += 1) {
    assert.equal(readAscii(data, offset, 4), "MTrk", `track ${index} must start with MTrk`);
    const length = (data[offset + 4] << 24) | (data[offset + 5] << 16) | (data[offset + 6] << 8) | data[offset + 7];
    offset += 8;
    const end = offset + length;
    assert.ok(end <= data.length, `track ${index} length fits in the file`);
    const events: ParsedEvent[] = [];
    let tick = 0;
    let running = 0;

    while (offset < end) {
      const [delta, next] = readVarLen(data, offset);
      offset = next;
      tick += delta;

      let status = data[offset];
      if (status < 0x80) {
        assert.notEqual(running, 0, "running status needs a previous status byte");
        status = running;
      } else {
        offset += 1;
        running = status;
      }

      if (status === 0xff) {
        const metaType = data[offset++];
        const [metaLength, payloadStart] = readVarLen(data, offset);
        offset = payloadStart;
        const metaData = [...data.slice(offset, offset + metaLength)];
        offset += metaLength;
        events.push({ tick, status, data: [], metaType, metaData });
        continue;
      }

      const high = status & 0xf0;
      const size = high === 0xc0 || high === 0xd0 ? 1 : 2;
      const payload = [...data.slice(offset, offset + size)];
      assert.equal(payload.length, size, "channel event has a full payload");
      offset += size;
      events.push({ tick, status, data: payload });
    }

    assert.equal(offset, end, `track ${index} parses exactly`);
    tracks.push(events);
  }

  return { format, trackCount, division, tracks };
}

function pitch(step: Pitch["step"], alter: number, octave: number): Pitch {
  return { step, alter, octave, midi: midiFor(step, alter, octave), name: pitchName(step, alter, octave) };
}

function makeMeasure(number: string, index: number, keyFifths: number): Measure {
  return {
    number,
    index,
    events: [],
    beats: 4,
    beatType: 4,
    divisions: 4,
    keyFifths,
    clefs: { 1: "treble", 2: "bass" },
  };
}

const score: Score = {
  title: "Minuet in G",
  composer: "Petzold",
  keyFifths: 1,
  time: { beats: 4, beatType: 4 },
  staves: 2,
  divisions: 4,
  measures: [makeMeasure("1", 0, 1), makeMeasure("2", 1, 1)],
  noteCount: 4,
  source: { kind: "pdf", name: "minuet.pdf" },
  warnings: [],
};

const charts: ChartMeasure[] = [
  {
    measure: score.measures[0],
    events: [
      {
        id: "0-right-0",
        measureIndex: 0,
        measureNumber: "1",
        onset: 0,
        duration: 1,
        hand: "right",
        notes: [{ pitch: pitch("D", 0, 5), finger: 1, hand: "right" }],
        type: "quarter",
        dots: 0,
        tieStart: false,
      },
      {
        id: "0-left-0",
        measureIndex: 0,
        measureNumber: "1",
        onset: 0,
        duration: 2,
        hand: "left",
        notes: [{ pitch: pitch("G", 0, 3), finger: 5, hand: "left" }],
        type: "half",
        dots: 0,
        tieStart: false,
      },
      {
        id: "0-right-2",
        measureIndex: 0,
        measureNumber: "1",
        onset: 2,
        duration: 1.5,
        hand: "right",
        notes: [
          { pitch: pitch("E", 0, 5), finger: 2, hand: "right" },
          { pitch: pitch("G", 0, 5), finger: 4, hand: "right" },
        ],
        type: "quarter",
        dots: 1,
        tieStart: false,
      },
    ],
  },
  {
    measure: score.measures[1],
    events: [
      {
        id: "1-right-1",
        measureIndex: 1,
        measureNumber: "2",
        onset: 1,
        duration: 1,
        hand: "right",
        notes: [{ pitch: pitch("C", 0, 5), finger: 3, hand: "right" }],
        type: "quarter",
        dots: 0,
        tieStart: false,
      },
    ],
  },
];

const bytes = buildMidiFile(score, charts);
const parsed = parseMidi(bytes);

assert.equal(parsed.format, 1, "format 1 file");
assert.equal(parsed.trackCount, 3, "conductor + two hand tracks");
assert.equal(parsed.division, MIDI_TICKS_PER_QUARTER, "PPQ division");

const [conductor, right, left] = parsed.tracks;
const metaOf = (events: ParsedEvent[], type: number) => events.filter((event) => event.metaType === type);

const trackNames = metaOf(conductor, 0x03).map((event) => new TextDecoder().decode(new Uint8Array(event.metaData ?? [])));
assert.ok(trackNames[0]?.includes("Minuet in G"), "conductor carries the title");
assert.equal(new TextDecoder().decode(new Uint8Array(metaOf(right, 0x03)[0]?.metaData ?? [])), "Right hand");
assert.equal(new TextDecoder().decode(new Uint8Array(metaOf(left, 0x03)[0]?.metaData ?? [])), "Left hand");

const tempo = metaOf(conductor, 0x51)[0];
assert.ok(tempo, "tempo event exists");
const tempoData = tempo?.metaData ?? [];
const microseconds = (tempoData[0] << 16) | (tempoData[1] << 8) | tempoData[2];
assert.equal(microseconds, Math.round(60_000_000 / MIDI_TEMPO_BPM), "tempo matches the playback tempo");

assert.deepEqual(metaOf(conductor, 0x58)[0]?.metaData, [4, 2, 24, 8], "4/4 time signature");
assert.deepEqual(metaOf(conductor, 0x59)[0]?.metaData, [1, 0], "one sharp, major key");

const markers = metaOf(conductor, 0x06).map((event) => new TextDecoder().decode(new Uint8Array(event.metaData ?? [])));
assert.deepEqual(markers, ["Measure 1", "Measure 2"], "measure markers");

const noteOns = (events: ParsedEvent[]) =>
  events.filter((event) => (event.status & 0xf0) === 0x90 && (event.data[1] ?? 0) > 0);
const noteOffs = (events: ParsedEvent[]) => events.filter((event) => (event.status & 0xf0) === 0x80);

const rightOn = noteOns(right);
const leftOn = noteOns(left);
assert.equal(rightOn.length, 4, "four right-hand notes");
assert.equal(leftOn.length, 1, "one left-hand note");
assert.equal(noteOffs(right).length, rightOn.length, "every right-hand note is released");
assert.equal(noteOffs(left).length, leftOn.length, "every left-hand note is released");

assert.ok(rightOn.every((event) => (event.status & 0x0f) === 0), "right hand uses channel 0");
assert.ok(leftOn.every((event) => (event.status & 0x0f) === 1), "left hand uses channel 1");

assert.deepEqual(
  rightOn.map((event) => [event.tick, event.data[0]]),
  [
    [0, 74],
    [960, 76],
    [960, 79],
    [2400, 72],
  ],
  "right-hand ticks include the chord and the second measure offset",
);
assert.deepEqual(leftOn.map((event) => [event.tick, event.data[0]]), [[0, 55]], "left hand starts on beat one");

const rightOffTicks = noteOffs(right).map((event) => event.tick).sort((a, b) => a - b);
assert.ok(rightOffTicks.includes(480), "quarter note ends after one beat");
assert.ok(rightOffTicks.includes(960 + Math.round(1.5 * MIDI_TICKS_PER_QUARTER)), "dotted quarter lasts 1.5 beats");
assert.deepEqual(
  noteOffs(left).map((event) => event.tick),
  [960],
  "half note ends after two beats",
);

const endOfTrack = (events: ParsedEvent[]) => events.filter((event) => event.metaType === 0x2f);
assert.ok(parsed.tracks.every((events) => endOfTrack(events).length === 1), "every track has an end-of-track event");

console.log(`OK: ${bytes.length} bytes, ${parsed.trackCount} tracks, ${rightOn.length + leftOn.length} notes`);

if (process.env.MIDI_OUT) {
  writeFileSync(process.env.MIDI_OUT, bytes);
  console.log(`Wrote ${process.env.MIDI_OUT}`);
}
