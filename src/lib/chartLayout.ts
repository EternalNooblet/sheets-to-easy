import type { ChartEvent, ChartMeasure } from "./fingering";
import type { Measure } from "./score";

export type ChartLayoutId = "snapshot" | "roll" | "grid";

export type ChartLayoutMeta = {
  id: ChartLayoutId;
  label: string;
  description: string;
};

export const CHART_LAYOUTS: ChartLayoutMeta[] = [
  {
    id: "snapshot",
    label: "Snapshots",
    description: "One keyboard snapshot per chord, right hand above left hand.",
  },
  {
    id: "roll",
    label: "Roll",
    description: "One piano roll with both hands on a shared pitch axis.",
  },
  {
    id: "grid",
    label: "Grid",
    description: "One column per beat, listing the notes and fingers in each hand.",
  },
];

const STORAGE_KEY = "sheets-to-easy-chart-layout";

/** Chart style used when nothing has been chosen yet. */
export const DEFAULT_CHART_LAYOUT: ChartLayoutId = "roll";

export function isChartLayoutId(value: unknown): value is ChartLayoutId {
  return CHART_LAYOUTS.some((layout) => layout.id === value);
}

export function readChartLayout(): ChartLayoutId {
  if (typeof window === "undefined") return DEFAULT_CHART_LAYOUT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    // "shared" was the old name for the single shared-axis roll.
    if (raw === "shared") return "roll";
    return isChartLayoutId(raw) ? raw : DEFAULT_CHART_LAYOUT;
  } catch {
    return DEFAULT_CHART_LAYOUT;
  }
}

export function writeChartLayout(layout: ChartLayoutId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, layout);
  } catch {
    /* choosing a layout should still work for this page */
  }
}

/** A measure's length in quarter notes, which is the unit used by ChartEvent.onset. */
export function measureQuarters(measure: Measure): number {
  const quarters = (measure.beats * 4) / measure.beatType;
  return Number.isFinite(quarters) && quarters > 0 ? quarters : 4;
}

export function beatNumber(onset: number): string {
  const beat = Math.round((onset + 1) * 100) / 100;
  if (Number.isInteger(beat)) return String(beat);
  return beat.toFixed(Number.isInteger(beat * 10) ? 1 : 2);
}

function visibleMeasures(charts: ChartMeasure[]): ChartMeasure[] {
  return charts.filter((chart) => chart.events.length > 0);
}

export type RollRow = { kind: "pitch"; midi: number } | { kind: "break" };

/**
 * Pitch rows for the roll, highest first. The renderer places rows from the
 * top down, so this order is what makes higher pitches appear higher on
 * screen. Runs of unused semitones longer than `maxGap` collapse into a break.
 */
export function buildRollRows(events: ChartEvent[], pad = 2, maxGap = 5): RollRow[] {
  const midis = [
    ...new Set(events.flatMap((event) => event.notes.map((note) => note.pitch.midi))),
  ].sort((a, b) => a - b);
  if (!midis.length) return [];
  const min = Math.max(0, midis[0] - pad);
  const max = Math.min(127, midis[midis.length - 1] + pad);
  const used = new Set(midis);
  const rows: RollRow[] = [];
  let cursor = min;

  while (cursor <= max) {
    if (used.has(cursor)) {
      rows.push({ kind: "pitch", midi: cursor });
      cursor += 1;
      continue;
    }
    let end = cursor;
    while (end + 1 <= max && !used.has(end + 1)) end += 1;
    const run = end - cursor + 1;
    if (run > maxGap) {
      rows.push({ kind: "break" });
    } else {
      for (let midi = cursor; midi <= end; midi += 1) {
        rows.push({ kind: "pitch", midi });
      }
    }
    cursor = end + 1;
  }
  // Rows are laid out from the top of the roll down, so the highest pitch
  // must come first: higher on screen means higher pitch.
  return rows.reverse();
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function chunkByBudget(
  charts: ChartMeasure[],
  width: number,
  cost: (chart: ChartMeasure) => number,
): ChartMeasure[][] {
  const groups: ChartMeasure[][] = [];
  const budget = Math.max(340, width - 36);
  let current: ChartMeasure[] = [];
  let used = 0;

  for (const chart of charts) {
    const measureCost = cost(chart);
    if (current.length > 0 && used + measureCost > budget) {
      groups.push(current);
      current = [];
      used = 0;
    }
    current.push(chart);
    used += measureCost;
  }
  if (current.length) groups.push(current);
  return groups;
}

function distinctOnsets(chart: ChartMeasure): number {
  return new Set(chart.events.map((event) => event.onset)).size;
}

/**
 * Split the piece into readable systems. The roll layout uses a fixed target
 * measure width; snapshots and the beat grid adapt to how many columns each
 * measure actually needs.
 */
export function groupChartsForLayout(
  charts: ChartMeasure[],
  layout: ChartLayoutId,
  width: number,
): ChartMeasure[][] {
  const visible = visibleMeasures(charts);
  if (!visible.length) return [];

  const safeWidth = Math.max(320, width);

  if (layout === "roll") {
    const perSystem =
      safeWidth < 320
        ? 1
        : safeWidth < 560
          ? 2
          : Math.max(2, Math.min(4, Math.floor(safeWidth / 300)));
    return chunk(visible, perSystem);
  }

  if (layout === "snapshot") {
    return chunkByBudget(visible, safeWidth, (chart) => distinctOnsets(chart) * 118);
  }

  return chunkByBudget(visible, safeWidth, (chart) => Math.max(1, chart.measure.beats) * 64);
}
