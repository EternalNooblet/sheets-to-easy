import assert from "node:assert/strict";
import { buildRollRows, DEFAULT_CHART_LAYOUT, readChartLayout } from "../../src/lib/chartLayout";
import type { ChartEvent } from "../../src/lib/fingering";
import { pitchName } from "../../src/lib/score";

const PITCH_CLASSES = [
  ["C", 0],
  ["C", 1],
  ["D", 0],
  ["D", 1],
  ["E", 0],
  ["F", 0],
  ["F", 1],
  ["G", 0],
  ["G", 1],
  ["A", 0],
  ["A", 1],
  ["B", 0],
] as const;

function event(midi: number, index: number): ChartEvent {
  const [step, alter] = PITCH_CLASSES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return {
    id: `event-${index}`,
    measureIndex: 0,
    measureNumber: "1",
    onset: index,
    duration: 1,
    hand: "right",
    notes: [
      {
        pitch: {
          step,
          alter,
          octave,
          midi,
          name: pitchName(step, alter, octave),
        },
        finger: 1,
        hand: "right",
      },
    ],
    type: "quarter",
    dots: 0,
    tieStart: false,
  };
}

const pitchRows = (rows: ReturnType<typeof buildRollRows>) =>
  rows.flatMap((row) => (row.kind === "pitch" ? [row.midi] : []));

const rows = buildRollRows([48, 50, 52, 60, 62, 72, 74].map(event));
const pitches = pitchRows(rows);

assert.equal(pitches[0], 76, "top row is the highest pitch plus padding");
assert.equal(pitches[pitches.length - 1], 46, "bottom row is the lowest pitch minus padding");
for (let index = 1; index < pitches.length; index += 1) {
  assert.ok(
    pitches[index - 1] > pitches[index],
    `rows must descend with pitch: ${pitches[index - 1]} -> ${pitches[index]}`,
  );
}
for (const midi of [48, 50, 52, 60, 62, 72, 74]) {
  assert.ok(pitches.includes(midi), `row for played pitch ${midi}`);
}
assert.deepEqual(
  rows.filter((row) => row.kind === "break").length,
  2,
  "large pitch gaps collapse into breaks",
);

const cluster = pitchRows(buildRollRows([60, 61, 62].map(event)));
assert.deepEqual(cluster, [64, 63, 62, 61, 60, 59, 58], "small gaps stay as pitch rows, highest first");

const wide = buildRollRows([48, 72].map(event));
assert.equal(wide.filter((row) => row.kind === "break").length, 1, "one wide gap is one break");
assert.equal(pitchRows(wide)[0], 74, "widest gap does not disturb the top row");
assert.equal(pitchRows(wide)[pitchRows(wide).length - 1], 46, "widest gap does not disturb the bottom row");

assert.deepEqual(buildRollRows([]), [], "no notes means no rows");

assert.equal(DEFAULT_CHART_LAYOUT, "roll", "roll is the default chart style");
const store = new Map<string, string>();
(globalThis as any).window = {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  },
};
store.set("sheets-to-easy-chart-layout", "shared");
assert.equal(readChartLayout(), "roll", "stored shared preference migrates to roll");
store.set("sheets-to-easy-chart-layout", "roll");
assert.equal(readChartLayout(), "roll", "stored roll preference stays roll");
store.set("sheets-to-easy-chart-layout", "grid");
assert.equal(readChartLayout(), "grid", "other stored preferences are kept");
store.set("sheets-to-easy-chart-layout", "snapshot");
assert.equal(readChartLayout(), "snapshot", "snapshot preference is kept");

console.log("OK: roll pitch rows run high-to-low with breaks preserved; default and migration are correct");
