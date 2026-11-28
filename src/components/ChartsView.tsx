import type { ChartMeasure } from "../lib/fingering";
import { ChartCard } from "./ChartCard";

export function ChartsView({ charts }: { charts: ChartMeasure[] }) {
  const visible = charts.filter((measure) => measure.events.length > 0);
  if (!visible.length) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-ink/60">
        No notes were found to chart.
      </div>
    );
  }
  return (
    <div className="space-y-9">
      {visible.map((measure) => (
        <section key={measure.measure.index} aria-label={`Measure ${measure.measure.number}`}>
          <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-line pb-2">
            <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/55">
              Measure {measure.measure.number}
            </h3>
            <span className="text-xs text-ink/40">
              {measure.events.length} {measure.events.length === 1 ? "chart" : "charts"}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {measure.events.map((event) => (
              <ChartCard key={event.id} event={event} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
