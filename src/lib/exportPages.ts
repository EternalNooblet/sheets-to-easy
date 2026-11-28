import type { ChartEvent, ChartMeasure } from "./fingering";
import type { Measure } from "./score";

export type ExportLayout = "charts" | "both";

export type ExportPageData = {
  events: ChartEvent[];
  measures: Measure[];
};

export function buildExportPages(charts: ChartMeasure[], layout: ExportLayout): ExportPageData[] {
  const pages: ExportPageData[] = [];
  if (layout === "charts") {
    const events = charts.flatMap((measure) => measure.events);
    for (let i = 0; i < events.length; i += 12) {
      pages.push({ events: events.slice(i, i + 12), measures: [] });
    }
    return pages;
  }

  let currentEvents: ChartEvent[] = [];
  let currentMeasures: Measure[] = [];

  const flush = () => {
    if (!currentEvents.length) return;
    pages.push({ events: currentEvents, measures: currentMeasures });
    currentEvents = [];
    currentMeasures = [];
  };

  for (const chartMeasure of charts) {
    if (!chartMeasure.events.length) continue;
    for (const event of chartMeasure.events) {
      const hasMeasure = currentMeasures.includes(chartMeasure.measure);
      if (currentEvents.length >= 12) flush();
      if (!hasMeasure && currentMeasures.length >= 4) flush();
      if (!currentMeasures.includes(chartMeasure.measure)) {
        currentMeasures.push(chartMeasure.measure);
      }
      currentEvents.push(event);
      if (currentEvents.length >= 12) flush();
    }
  }
  flush();
  return pages;
}
