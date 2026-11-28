import { useEffect, useRef, useState } from "react";
import type { ChartMeasure } from "../lib/fingering";
import type { ChartLayoutId } from "../lib/chartLayout";
import { SnapshotChart } from "./SnapshotChart";
import { PianoRollChart } from "./PianoRollChart";
import { BeatGridChart } from "./BeatGridChart";

export function ChartBoard({
  charts,
  layout,
  compact = false,
  print = false,
}: {
  charts: ChartMeasure[];
  layout: ChartLayoutId;
  compact?: boolean;
  /** Print/export mode: snapshot columns wrap instead of scrolling. */
  print?: boolean;
}) {
  const [width, setWidth] = useState(compact ? 560 : 960);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const measure = () => {
      const next = Math.max(280, Math.floor(element.getBoundingClientRect().width));
      setWidth((current) => (Math.abs(current - next) > 1 ? next : current));
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  if (!charts.some((chart) => chart.events.length > 0)) return null;

  const tight = compact || width < 700;

  return (
    <div ref={ref} className="min-w-0" style={{ width: "100%", overflow: "hidden" }}>
      {layout === "snapshot" ? (
        <SnapshotChart charts={charts} width={width} compact={tight} print={print} />
      ) : layout === "grid" ? (
        <BeatGridChart charts={charts} width={width} compact={tight} />
      ) : (
        <PianoRollChart
          charts={charts}
          width={width}
          compact={compact}
          shared={layout === "shared"}
        />
      )}
    </div>
  );
}
