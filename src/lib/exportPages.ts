import type { ChartLayoutId } from "./chartLayout";
import type { ChartMeasure } from "./fingering";
import type { Measure } from "./score";

export type ExportLayout = "charts" | "both";

export type ExportPageData = {
  charts: ChartMeasure[];
  measures: Measure[];
};

/**
 * Whole measures per page. The page renderer fits several chart systems on
 * one A4 sheet; these counts leave enough vertical room for the densest
 * layout of each style.
 */
const CHART_PAGE_SIZE: Record<ChartLayoutId, number> = {
  snapshot: 4,
  roll: 3,
  shared: 3,
  grid: 12,
};

const BOTH_PAGE_SIZE: Record<ChartLayoutId, number> = {
  snapshot: 3,
  roll: 4,
  shared: 4,
  grid: 8,
};

export function exportPageSize(layout: ExportLayout, chartStyle: ChartLayoutId): number {
  return layout === "charts" ? CHART_PAGE_SIZE[chartStyle] : BOTH_PAGE_SIZE[chartStyle];
}

function toPage(charts: ChartMeasure[]): ExportPageData {
  return {
    charts,
    measures: charts.map((chart) => chart.measure),
  };
}

export function buildExportPages(
  charts: ChartMeasure[],
  layout: ExportLayout,
  chartStyle: ChartLayoutId,
): ExportPageData[] {
  const visible = charts.filter((chart) => chart.events.length > 0);
  if (!visible.length) return [];

  const size = exportPageSize(layout, chartStyle);
  const pages: ExportPageData[] = [];
  for (let index = 0; index < visible.length; index += size) {
    pages.push(toPage(visible.slice(index, index + size)));
  }
  return pages;
}
