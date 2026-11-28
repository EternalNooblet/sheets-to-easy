import type { ChartMeasure } from "../lib/fingering";
import type { ChartLayoutId } from "../lib/chartLayout";
import { ChartBoard } from "./ChartBoard";

export function ChartsView({
  charts,
  layout,
}: {
  charts: ChartMeasure[];
  layout: ChartLayoutId;
}) {
  const visible = charts.filter((measure) => measure.events.length > 0);
  if (!visible.length) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-ink/60">
        No notes were found to chart.
      </div>
    );
  }
  return <ChartBoard charts={charts} layout={layout} />;
}
