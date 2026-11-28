import type { ChartMeasure } from "./fingering";
import type { Measure } from "./score";

export type ChartLayoutId = "snapshot" | "roll" | "shared" | "grid";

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
    description: "Two stacked piano rolls with a shared beat ruler, right hand above left.",
  },
  {
    id: "shared",
    label: "Shared",
    description: "One piano roll with both hands on a shared pitch axis.",
  },
  {
    id: "grid",
    label: "Grid",
    description: "One column per beat, listing the notes and fingers in each hand.",
  },
];

const STORAGE_KEY = "sheets-to-easy-chart-layout";

export function isChartLayoutId(value: unknown): value is ChartLayoutId {
  return CHART_LAYOUTS.some((layout) => layout.id === value);
}

export function readChartLayout(): ChartLayoutId {
  if (typeof window === "undefined") return "roll";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return isChartLayoutId(raw) ? raw : "roll";
  } catch {
    return "roll";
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
 * Split the piece into readable systems. The roll layouts use a fixed target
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

  if (layout === "roll" || layout === "shared") {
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
