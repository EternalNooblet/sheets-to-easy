import type { CSSProperties } from "react";
import type { ChartEvent, ChartMeasure, Hand } from "../lib/fingering";
import { beatNumber, groupChartsForLayout } from "../lib/chartLayout";
import { durationName, shortHandLabel } from "../lib/score";
import { handTone } from "../lib/handTone";
import { PianoKeys } from "./PianoKeys";

const PAD = 9;
const LABEL_W = 32;
const GAP = 4;

type Column = {
  measure: ChartMeasure["measure"];
  measureIndex: number;
  onset: number;
  right?: ChartEvent;
  left?: ChartEvent;
};

function buildColumns(system: ChartMeasure[]): Column[] {
  const columns: Column[] = [];
  for (const chart of system) {
    const onsets = [...new Set(chart.events.map((event) => event.onset))].sort((a, b) => a - b);
    for (const onset of onsets) {
      columns.push({
        measure: chart.measure,
        measureIndex: chart.measure.index,
        onset,
        right: chart.events.find((event) => event.hand === "right" && event.onset === onset),
        left: chart.events.find((event) => event.hand === "left" && event.onset === onset),
      });
    }
  }
  return columns;
}

function SnapshotChunk({
  event,
  width,
  compact,
}: {
  event: ChartEvent;
  width: number;
  compact: boolean;
}) {
  const tone = handTone(event.hand);
  return (
    <div
      title={`${shortHandLabel(event.hand)} · beat ${beatNumber(event.onset)} · ${durationName(event.duration)}`}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, minWidth: 0 }}
    >
      <PianoKeys
        notes={event.notes}
        hand={event.hand}
        width={Math.max(52, width)}
        height={compact ? 32 : 38}
        compact
      />
      <div
        className="flex flex-wrap items-center justify-center"
        style={{ gap: "0 6px", fontSize: compact ? 7.5 : 8.5, lineHeight: 1.2, color: tone.accent, fontWeight: 600 }}
      >
        {event.notes.map((note, index) => (
          <span key={`${note.pitch.midi}-${index}`} style={{ whiteSpace: "nowrap" }}>
            {note.pitch.name}
            <span style={{ opacity: 0.72 }}>·{note.finger}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function SnapshotRow({
  columns,
  hand,
  columnWidth,
  compact,
  gridStyle,
}: {
  columns: Column[];
  hand: Hand;
  columnWidth: number;
  compact: boolean;
  gridStyle: CSSProperties;
}) {
  const tone = handTone(hand);
  return (
    <div style={{ ...gridStyle, alignItems: "center" }}>
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 2 }}>
        <span
          className="inline-flex items-center justify-center rounded-full font-semibold uppercase"
          style={{
            background: tone.accent,
            color: tone.on,
            fontSize: compact ? 6.5 : 7,
            letterSpacing: "0.03em",
            padding: compact ? "2px 4px" : "2px 5px",
            whiteSpace: "nowrap",
            maxWidth: LABEL_W - 2,
          }}
        >
          {compact ? (hand === "right" ? "R" : "L") : shortHandLabel(hand)}
        </span>
      </div>
      {columns.map((column, index) => {
        const event = hand === "right" ? column.right : column.left;
        const startsMeasure = index > 0 && column.measureIndex !== columns[index - 1].measureIndex;
        return (
          <div
            key={`${hand}-${column.measureIndex}-${column.onset}`}
            style={{
              minWidth: 0,
              borderLeft: startsMeasure ? "1px solid var(--color-line)" : undefined,
              paddingLeft: startsMeasure ? GAP : 0,
              display: "flex",
              justifyContent: "center",
            }}
          >
            {event ? (
              <SnapshotChunk event={event} width={columnWidth - 2} compact={compact} />
            ) : (
              <span
                aria-hidden="true"
                style={{
                  color: "var(--chart-muted)",
                  opacity: 0.28,
                  fontSize: 14,
                  lineHeight: `${compact ? 50 : 58}px`,
                }}
              >
                ·
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SnapshotGroup({
  columns,
  columnWidth,
  compact,
}: {
  columns: Column[];
  columnWidth: number;
  compact: boolean;
}) {
  const contentWidth = LABEL_W + columns.length * columnWidth + GAP * columns.length;
  const gridStyle: CSSProperties = {
    display: "grid",
    gridTemplateColumns: `${LABEL_W}px repeat(${columns.length}, minmax(${columnWidth}px, 1fr))`,
    columnGap: GAP,
    width: "100%",
    minWidth: contentWidth,
  };

  return (
    <>
      <div style={{ ...gridStyle, marginBottom: 4 }}>
        <span />
        {columns.map((column, index) => {
          const startsMeasure = index > 0 && column.measureIndex !== columns[index - 1].measureIndex;
          return (
            <div
              key={`head-${column.measureIndex}-${column.onset}`}
              style={{
                minWidth: 0,
                textAlign: "center",
                borderLeft: startsMeasure ? "1px solid var(--color-line)" : undefined,
                paddingLeft: startsMeasure ? GAP : 0,
                lineHeight: 1.15,
              }}
            >
              <div
                style={{
                  fontSize: 7.5,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--chart-muted)",
                  minHeight: 10,
                }}
              >
                {startsMeasure || index === 0 ? `M.${column.measure.number}` : ""}
              </div>
              <div
                style={{
                  fontSize: compact ? 8 : 9,
                  fontWeight: 600,
                  color: "var(--color-ink)",
                  opacity: 0.55,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {beatNumber(column.onset)}
              </div>
            </div>
          );
        })}
      </div>

      <SnapshotRow
        columns={columns}
        hand="right"
        columnWidth={columnWidth}
        compact={compact}
        gridStyle={gridStyle}
      />
      <div style={{ height: 10 }} />
      <SnapshotRow
        columns={columns}
        hand="left"
        columnWidth={columnWidth}
        compact={compact}
        gridStyle={gridStyle}
      />
    </>
  );
}

export function SnapshotChart({
  charts,
  width,
  compact = false,
  print = false,
}: {
  charts: ChartMeasure[];
  width: number;
  compact?: boolean;
  /** Wrap wide measures onto extra rows instead of scrolling, for export. */
  print?: boolean;
}) {
  const systems = groupChartsForLayout(charts, "snapshot", width);
  const inner = Math.max(1, width - PAD * 2 - 2);
  const minColumn = print ? 72 : compact ? 88 : 92;

  return (
    <div className="space-y-5">
      {systems.map((system, systemIndex) => {
        const columns = buildColumns(system);
        if (!columns.length) return null;
        const from = system[0].measure.number;
        const to = system[system.length - 1].measure.number;
        const maxColumns = print
          ? Math.max(2, Math.floor((inner - LABEL_W) / (minColumn + GAP)))
          : columns.length;
        const groups: Column[][] = [];
        for (let index = 0; index < columns.length; index += maxColumns) {
          groups.push(columns.slice(index, index + maxColumns));
        }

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
              overflowX: print ? "hidden" : "auto",
            }}
          >
            {groups.map((group, groupIndex) => {
              const columnWidth = Math.max(
                minColumn,
                (inner - LABEL_W - GAP * group.length) / Math.max(1, group.length),
              );
              return (
                <div
                  key={`group-${groupIndex}`}
                  style={{
                    marginTop: print && groupIndex > 0 ? 10 : 0,
                    paddingTop: print && groupIndex > 0 ? 10 : 0,
                    borderTop:
                      print && groupIndex > 0
                        ? "1px solid var(--color-line)"
                        : undefined,
                  }}
                >
                  <SnapshotGroup
                    columns={group}
                    columnWidth={columnWidth}
                    compact={compact}
                  />
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
