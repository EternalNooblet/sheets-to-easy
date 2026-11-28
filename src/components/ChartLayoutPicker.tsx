import { CHART_LAYOUTS, type ChartLayoutId } from "../lib/chartLayout";

export function ChartLayoutPicker({
  value,
  onChange,
}: {
  value: ChartLayoutId;
  onChange: (layout: ChartLayoutId) => void;
}) {
  return (
    <div
      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-paper p-1"
      role="group"
      aria-label="Chart style"
    >
      {CHART_LAYOUTS.map((layout) => {
        const active = value === layout.id;
        return (
          <button
            key={layout.id}
            type="button"
            aria-pressed={active}
            title={layout.description}
            onClick={() => onChange(layout.id)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              active ? "bg-ink text-paper shadow-sm" : "text-ink/55 hover:text-ink"
            }`}
          >
            {layout.label}
          </button>
        );
      })}
    </div>
  );
}
