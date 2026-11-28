import type { ChartMeasure } from "../lib/fingering";
import type { Score } from "../lib/score";
import { ChartCard } from "./ChartCard";
import { SheetMusic } from "./SheetMusic";

function chunkCharts(charts: ChartMeasure[], size: number): ChartMeasure[][] {
  const chunks: ChartMeasure[][] = [];
  let current: ChartMeasure[] = [];
  for (const measure of charts) {
    if (!measure.events.length) continue;
    current.push(measure);
    if (current.length >= size) {
      chunks.push(current);
      current = [];
    }
  }
  if (current.length) chunks.push(current);
  return chunks;
}

export function BothView({ charts, score }: { charts: ChartMeasure[]; score: Score }) {
  const chunks = chunkCharts(charts, 4);
  return (
    <div className="space-y-6">
      {chunks.map((chunk, index) => {
        const measures = chunk.map((item) => item.measure);
        const events = chunk.flatMap((item) => item.events);
        const from = measures[0]?.number;
        const to = measures[measures.length - 1]?.number;
        return (
          <section key={`${from}-${index}`} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
              <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/55">
                Measures {from}
                {to && to !== from ? `–${to}` : ""}
              </h3>
              <span className="text-xs text-ink/40">{events.length} finger charts</span>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="min-w-0 rounded-xl border border-line/70 bg-paper/50 p-3">
                <SheetMusic score={score} measures={measures} width={520} />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {events.map((event) => (
                  <ChartCard key={event.id} event={event} />
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
