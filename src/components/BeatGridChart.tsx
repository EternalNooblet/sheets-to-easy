import type { CSSProperties } from "react";
import type { ChartEvent, ChartMeasure, Hand } from "../lib/fingering";
import { groupChartsForLayout, measureQuarters } from "../lib/chartLayout";
import { durationName, shortHandLabel } from "../lib/score";
import { handTone } from "../lib/handTone";

const PAD = 8;
const LABEL_W = 34;

type GridEvent = { event: ChartEvent; frac: number };

type GridColumn = {
  measure: ChartMeasure["measure"];
  beatIndex: number;
  startsMeasure: boolean;
  events: GridEvent[];
};

function buildColumns(system: ChartMeasure[]): GridColumn[] {
  const columns: GridColumn[] = [];
  for (const chart of system) {
    const measure = chart.measure;
    const beats = Math.max(1, measure.beats);
    const quarters = measureQuarters(measure);
    const byBeat = new Map<number, GridEvent[]>();

    for (const event of chart.events) {
      const relative = (event.onset / quarters) * beats;
      const beatIndex = Math.min(beats - 1, Math.max(0, Math.floor(relative + 1e-6)));
      const frac = Math.max(0, relative - beatIndex);
      const list = byBeat.get(beatIndex) ?? [];
      list.push({ event, frac });
      byBeat.set(beatIndex, list);
    }

    for (let beatIndex = 0; beatIndex < beats; beatIndex += 1) {
      columns.push({
        measure,
        beatIndex,
        startsMeasure: beatIndex === 0,
        events: (byBeat.get(beatIndex) ?? []).sort(
          (a, b) => a.frac - b.frac || a.event.onset - b.event.onset,
        ),
      });
    }
  }
  return columns;
}

function fractionLabel(frac: number): string | null {
  if (frac < 0.02) return null;
  const known: Array<[number, string]> = [
    [0.25, "¼"],
    [0.5, "½"],
    [0.75, "¾"],
    [1 / 3, "⅓"],
    [2 / 3, "⅔"],
  ];
  const hit = known.find(([value]) => Math.abs(value - frac) < 0.04);
  if (hit) return hit[1];
  return `${Math.round(frac * 100)}%`;
}

function GridChip({
  event,
  frac,
  compact,
}: {
  event: ChartEvent;
  frac: number;
  compact: boolean;
}) {
  const tone = handTone(event.hand);
  const offset = fractionLabel(frac);
  return (
    <div
      title={`${shortHandLabel(event.hand)} · beat ${event.onset + 1} · ${durationName(event.duration)}`}
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "2px 5px",
        padding: compact ? "2px 3px" : "2px 4px",
        borderRadius: 6,
        background: tone.soft,
        border: `1px solid ${tone.border}`,
        minWidth: 0,
      }}
    >
      {offset ? (
        <span
          title={`Starts ${offset} of the way through the beat`}
          style={{
            fontSize: 7.5,
            fontWeight: 700,
            color: "var(--chart-muted)",
            lineHeight: 1,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {offset}
        </span>
      ) : null}
      {event.notes.map((note, index) => (
        <span
          key={`${note.pitch.midi}-${index}`}
          style={{ display: "inline-flex", alignItems: "center", gap: 2, whiteSpace: "nowrap" }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: compact ? 12 : 14,
              height: compact ? 12 : 14,
              borderRadius: 999,
              background: tone.accent,
              color: tone.on,
              fontSize: compact ? 7 : 8,
              fontWeight: 700,
              lineHeight: 1,
              flex: "none",
            }}
          >
            {note.finger}
          </span>
          <span
            style={{
              fontSize: compact ? 8 : 9.5,
              fontWeight: 600,
              color: "var(--color-ink)",
              lineHeight: 1.15,
            }}
          >
            {note.pitch.name}
          </span>
        </span>
      ))}
    </div>
  );
}

function LaneLabel({ hand, compact }: { hand: Hand; compact: boolean }) {
  const tone = handTone(hand);
  return (
    <div
      style={{
        width: LABEL_W,
        flex: "none",
        display: "flex",
        justifyContent: "center",
        paddingTop: 3,
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: tone.accent,
          color: tone.on,
          borderRadius: 999,
          padding: compact ? "2px 4px" : "2px 5px",
          fontSize: compact ? 6.5 : 7,
          fontWeight: 700,
          letterSpacing: "0.03em",
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        }}
      >
        {compact ? (hand === "right" ? "R" : "L") : shortHandLabel(hand)}
      </span>
    </div>
  );
}

export function BeatGridChart({
  charts,
  width,
  compact = false,
}: {
  charts: ChartMeasure[];
  width: number;
  compact?: boolean;
}) {
  const systems = groupChartsForLayout(charts, "grid", width);
  const columnsStyle: CSSProperties = {
    flex: 1,
    minWidth: 0,
    display: "grid",
  };

  return (
    <div className="space-y-5">
      {systems.map((system, systemIndex) => {
        const columns = buildColumns(system);
        if (!columns.length) return null;
        const totalBeats = columns.length;
        const template = `repeat(${Math.max(1, totalBeats)}, minmax(0, 1fr))`;
        const from = system[0].measure.number;
        const to = system[system.length - 1].measure.number;

        return (
          <section
            key={`${systemIndex}-${from}`}
            aria-label={`Measures ${from}${to !== from ? ` to ${to}` : ""}`}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: PAD,
              border: "1px solid var(--color-line)",
              borderRadius: 16,
              background: "var(--color-surface)",
            }}
          >
            <div style={{ display: "flex" }}>
              <div style={{ width: LABEL_W, flex: "none" }} />
              <div style={{ ...columnsStyle, gridTemplateColumns: template }}>
                {system.map((chart, index) => (
                  <div
                    key={`measure-${chart.measure.index}`}
                    style={{
                      gridColumn: `span ${Math.max(1, chart.measure.beats)}`,
                      borderLeft:
                        index > 0 ? "1px solid var(--color-line)" : undefined,
                      paddingLeft: 5,
                      paddingBottom: 3,
                      fontSize: 7.5,
                      fontWeight: 700,
                      letterSpacing: "0.09em",
                      textTransform: "uppercase",
                      color: "var(--chart-muted)",
                    }}
                  >
                    M.{chart.measure.number}
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", borderBottom: "1px solid var(--color-line)" }}>
              <div style={{ width: LABEL_W, flex: "none" }} />
              <div style={{ ...columnsStyle, gridTemplateColumns: template }}>
                {columns.map((column, index) => (
                  <div
                    key={`beat-${column.measure.index}-${column.beatIndex}`}
                    style={{
                      borderLeft:
                        index > 0 && column.startsMeasure
                          ? "1px solid var(--color-line)"
                          : undefined,
                      textAlign: "center",
                      fontSize: compact ? 7.5 : 8.5,
                      fontWeight: 600,
                      color: "var(--color-ink)",
                      opacity: 0.5,
                      padding: "2px 0 3px",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {column.beatIndex + 1}
                  </div>
                ))}
              </div>
            </div>

            {(["right", "left"] as const).map((hand) => (
              <div
                key={hand}
                style={{
                  display: "flex",
                  alignItems: "stretch",
                  borderBottom: hand === "right" ? "1px solid var(--color-line)" : undefined,
                }}
              >
                <LaneLabel hand={hand} compact={compact} />
                <div style={{ ...columnsStyle, gridTemplateColumns: template }}>
                  {columns.map((column, index) => {
                    const events = column.events.filter((item) => item.event.hand === hand);
                    return (
                      <div
                        key={`${hand}-${column.measure.index}-${column.beatIndex}`}
                        style={{
                          minWidth: 0,
                          minHeight: compact ? 34 : 38,
                          borderLeft:
                            index > 0 && column.startsMeasure
                              ? "1px solid var(--color-line)"
                              : undefined,
                          padding: compact ? 2 : 3,
                          display: "flex",
                          flexDirection: "column",
                          gap: 2,
                          justifyContent: "flex-start",
                        }}
                      >
                        {events.length ? (
                          events.map(({ event, frac }) => (
                            <GridChip
                              key={event.id}
                              event={event}
                              frac={frac}
                              compact={compact}
                            />
                          ))
                        ) : (
                          <span
                            aria-hidden="true"
                            style={{
                              margin: "auto",
                              color: "var(--chart-muted)",
                              opacity: 0.25,
                              fontSize: 11,
                              lineHeight: 1,
                            }}
                          >
                            ·
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
