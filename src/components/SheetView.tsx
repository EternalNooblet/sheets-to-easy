import type { Score } from "../lib/score";
import { SheetMusic } from "./SheetMusic";

export function SheetView({ score }: { score: Score }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink/55">Sheet music</h3>
        <span className="text-xs text-ink/40">Drawn from the notes we read, not the original file</span>
      </div>
      <SheetMusic score={score} width={1080} />
    </div>
  );
}
