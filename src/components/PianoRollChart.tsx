import type { ReactNode } from "react";
import type { ChartEvent, ChartMeasure, Hand } from "../lib/fingering";
import { buildRollRows, groupChartsForLayout, measureQuarters } from "../lib/chartLayout";
import { durationName, isBlackKey, shortHandLabel } from "../lib/score";
import { handTone } from "../lib/handTone";

const HEADER_H = 24;
const HEADER_H_COMPACT = 20;
const BOTTOM_PAD = 10;
const BOTTOM_PAD_COMPACT = 6;
const TAG_W = 16;
const RAIL_W = 22;
const RIGHT_PAD = 2;

type PitchCell = { top: number; height: number };

type MeasureTime = {
  chart: ChartMeasure;
  startX: number;
  width: number;
  quarters: number;
};

type TimeMap = {
  measures: MeasureTime[];
  scale: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function pitchName(midi: number): string {
  return `C${Math.floor(midi / 12) - 1}`;
}

function buildTimes(system: ChartMeasure[], left: number, width: number): TimeMap {
  const totalQuarters = system.reduce((sum, chart) => sum + measureQuarters(chart.measure), 0) || 1;
  const usable = Math.max(40, width - left - RIGHT_PAD);
  const scale = usable / totalQuarters;
  let cursor = 0;
  const measures = system.map((chart) => {
    const quarters = measureQuarters(chart.measure);
    const item = {
      chart,
      startX: left + cursor * scale,
      width: quarters * scale,
      quarters,
    };
    cursor += quarters;
    return item;
  });
  return { measures, scale };
}

function KeyRow({
  x,
  y,
  height,
  midi,
  compact,
}: {
  x: number;
  y: number;
  height: number;
  midi: number;
  compact: boolean;
}) {
  const black = isBlackKey(midi);
  const isC = ((midi % 12) + 12) % 12 === 0;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={RAIL_W}
        height={height}
        fill="var(--key-white)"
        stroke="var(--key-line)"
        strokeWidth={0.45}
      />
      {black ? (
        <rect x={x} y={y} width={RAIL_W} height={height} fill="var(--key-black)" />
      ) : null}
      {isC ? (
        <text
          x={x + 2}
          y={y + height * 0.72}
          fontSize={compact ? 5.5 : 6.5}
          fontWeight={600}
          fill="var(--key-label)"
        >
          {pitchName(midi)}
        </text>
      ) : null}
    </g>
  );
}

function RollNotes({
  events,
  hand,
  times,
  yForMidi,
  compact,
}: {
  events: ChartEvent[];
  hand: Hand;
  times: TimeMap;
  yForMidi: (midi: number) => PitchCell | null;
  compact: boolean;
}) {
  const tone = handTone(hand);
  const byMeasure = new Map(times.measures.map((item) => [item.chart.measure.index, item]));
  const nodes: ReactNode[] = [];
  const minWidth = compact ? 10 : 12;

  for (const event of events) {
    const measure = byMeasure.get(event.measureIndex);
    if (!measure) continue;
    const x = measure.startX + event.onset * times.scale;
    const maxWidth = measure.startX + measure.width - x - 1;
    if (maxWidth <= 0) continue;
    const desired = event.duration * times.scale - 1.5;
    const width = Math.max(minWidth, Math.min(desired, maxWidth));

    event.notes.forEach((note, noteIndex) => {
      const cell = yForMidi(note.pitch.midi);
      if (!cell) return;
      const height = Math.max(6, Math.min(cell.height - 1.2, compact ? 12 : 16));
      const y = cell.top + (cell.height - height) / 2;
      const badgeRadius = Math.max(
        3,
        Math.min(compact ? 6 : 7.5, height * 0.44, (width - 2) / 2.7),
      );
      const badgeFont = Math.max(compact ? 4.8 : 6, Math.min(compact ? 7.5 : 9, badgeRadius * 1.35));
      const showName = height >= 9 && width - (badgeRadius * 2 + 5) >= 13;
      const centerX = showName ? x + badgeRadius + 2 : x + width / 2;
      const centerY = y + height / 2;

      nodes.push(
        <g key={`${event.id}-${note.pitch.midi}-${noteIndex}`}>
          <title>
            {`${shortHandLabel(hand)} · finger ${note.finger} · ${note.pitch.name} · beat ${event.onset + 1} · ${durationName(event.duration)}`}
          </title>
          <rect
            x={x}
            y={y}
            width={width}
            height={height}
            rx={3}
            fill={tone.soft}
            stroke={tone.accent}
            strokeWidth={1.1}
          />
          <circle
            cx={centerX}
            cy={centerY}
            r={badgeRadius}
            fill={tone.accent}
          />
          <text
            x={centerX}
            y={centerY + badgeFont * 0.02}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={badgeFont}
            fontWeight={700}
            fill={tone.on}
          >
            {note.finger}
          </text>
          {showName ? (
            <text
              x={x + badgeRadius * 2 + 5}
              y={centerY + 0.5}
              dominantBaseline="central"
              fontSize={clamp(6.5, height * 0.58, compact ? 8 : 9.5)}
              fontWeight={600}
              fill={tone.accent}
            >
              {note.pitch.name}
            </text>
          ) : null}
        </g>,
      );
    });
  }

  return <g>{nodes}</g>;
}

function LaneGrid({
  top,
  height,
  width,
  times,
}: {
  top: number;
  height: number;
  width: number;
  times: TimeMap;
}) {
  const left = TAG_W + RAIL_W + 4;
  return (
    <g>
      {times.measures.map((measure) => {
        const beats = Math.max(1, measure.chart.measure.beats);
        const beatQuarters = measure.quarters / beats;
        return (
          <g key={`grid-${measure.chart.measure.index}`}>
            {Array.from({ length: beats }, (_, beat) => {
              const x = measure.startX + beat * beatQuarters * times.scale;
              return (
                <line
                  key={`beat-${beat}`}
                  x1={x}
                  x2={x}
                  y1={top}
                  y2={top + height}
                  stroke="var(--key-line)"
                  strokeWidth={0.7}
                  opacity={0.16}
                />
              );
            })}
            <line
              x1={measure.startX + measure.width}
              x2={measure.startX + measure.width}
              y1={top}
              y2={top + height}
              stroke="var(--color-line)"
              strokeWidth={1.1}
            />
          </g>
        );
      })}
      <line
        x1={left}
        x2={width - RIGHT_PAD}
        y1={top}
        y2={top}
        stroke="var(--color-line)"
        strokeWidth={0.9}
      />
    </g>
  );
}

function RollHeader({
  times,
  width,
  compact,
}: {
  times: TimeMap;
  width: number;
  compact: boolean;
}) {
  return (
    <g>
      {times.measures.map((measure) => {
        const beats = Math.max(1, measure.chart.measure.beats);
        const beatQuarters = measure.quarters / beats;
        const spacing = beatQuarters * times.scale;
        return (
          <g key={`header-${measure.chart.measure.index}`}>
            <text
              x={measure.startX + 2}
              y={compact ? 8 : 9}
              fontSize={compact ? 6.5 : 7.5}
              fontWeight={700}
              letterSpacing="0.08em"
              fill="var(--chart-muted)"
            >
              {`M.${measure.chart.measure.number}`}
            </text>
            {spacing >= 11
              ? Array.from({ length: beats }, (_, beat) => (
                  <text
                    key={`beat-label-${beat}`}
                    x={measure.startX + beat * beatQuarters * times.scale + 3}
                    y={compact ? 17 : 20}
                    fontSize={compact ? 7.5 : 8.5}
                    fontWeight={600}
                    fill="var(--color-ink)"
                    opacity={0.48}
                    fontVariant="tabular-nums"
                  >
                    {beat + 1}
                  </text>
                ))
              : null}
          </g>
        );
      })}
      {width >= 520 ? (
        <g transform={`translate(${width - 108}, ${compact ? 3 : 4})`} fontSize={compact ? 6 : 7}>
          <rect
            x={0}
            y={0}
            width={50}
            height={compact ? 11 : 12}
            rx={6}
            fill="var(--hand-right-bg)"
            stroke="var(--hand-right-border)"
          />
          <text
            x={25}
            y={compact ? 8 : 8.5}
            textAnchor="middle"
            dominantBaseline="central"
            fontWeight={700}
            fill="var(--hand-right)"
          >
            R.H.
          </text>
          <rect
            x={56}
            y={0}
            width={50}
            height={compact ? 11 : 12}
            rx={6}
            fill="var(--hand-left-bg)"
            stroke="var(--hand-left-border)"
          />
          <text
            x={81}
            y={compact ? 8 : 8.5}
            textAnchor="middle"
            dominantBaseline="central"
            fontWeight={700}
            fill="var(--hand-left)"
          >
            L.H.
          </text>
        </g>
      ) : null}
    </g>
  );
}

function RollSystem({
  system,
  width,
  compact,
}: {
  system: ChartMeasure[];
  width: number;
  compact: boolean;
}) {
  const events = system.flatMap((chart) => chart.events);
  const rows = buildRollRows(events);
  if (!rows.length) return null;
  const narrow = width < 560;
  const headerH = compact || narrow ? HEADER_H_COMPACT : HEADER_H;
  const bottomPad = compact || narrow ? BOTTOM_PAD_COMPACT : BOTTOM_PAD;
  const units = rows.reduce((sum, row) => sum + (row.kind === "break" ? 1.7 : 1), 0);
  const laneHeight = clamp(
    units * (compact ? 9 : narrow ? 10.5 : 12),
    compact ? 100 : narrow ? 100 : 130,
    compact ? 210 : narrow ? 230 : 300,
  );
  const unit = laneHeight / units;
  const left = TAG_W + RAIL_W + 4;
  const times = buildTimes(system, left, width);
  const height = headerH + laneHeight + bottomPad;

  const cells = new Map<number, PitchCell>();
  const breakTops = new Map<number, { top: number; height: number }>();
  let cursor = headerH;
  rows.forEach((row, index) => {
    if (row.kind === "break") {
      const breakHeight = unit * 1.7;
      breakTops.set(index, { top: cursor, height: breakHeight });
      cursor += breakHeight;
    } else {
      cells.set(row.midi, { top: cursor, height: unit });
      cursor += unit;
    }
  });

  const yForMidi = (midi: number): PitchCell | null => cells.get(midi) ?? null;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Piano roll for measures ${system[0].measure.number} to ${system[system.length - 1].measure.number}`}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}
    >
      <RollHeader times={times} width={width} compact={compact || narrow} />

      <text
        x={TAG_W / 2}
        y={headerH + laneHeight / 2}
        transform={`rotate(-90 ${TAG_W / 2} ${headerH + laneHeight / 2})`}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={compact ? 6.5 : 7.5}
        fontWeight={700}
        letterSpacing="0.06em"
        fill="var(--chart-muted)"
      >
        R+L
      </text>

      <rect
        x={left}
        y={headerH}
        width={width - left - RIGHT_PAD}
        height={laneHeight}
        fill="var(--color-paper)"
        stroke="var(--color-line)"
        strokeWidth={0.9}
        rx={3}
      />

      {rows.map((row, index) => {
        if (row.kind === "break") {
          const band = breakTops.get(index);
          if (!band) return null;
          return (
            <g key={`roll-break-${index}`}>
              <rect
                x={TAG_W}
                y={band.top}
                width={RAIL_W}
                height={band.height}
                fill="var(--color-paper-2)"
                stroke="var(--color-line)"
                strokeWidth={0.5}
              />
              <rect
                x={left}
                y={band.top}
                width={width - left - RIGHT_PAD}
                height={band.height}
                fill="var(--color-paper-2)"
                opacity={0.55}
              />
              <line
                x1={left}
                x2={width - RIGHT_PAD}
                y1={band.top + band.height / 2}
                y2={band.top + band.height / 2}
                stroke="var(--color-line)"
                strokeWidth={0.8}
                strokeDasharray="4 3"
              />
            </g>
          );
        }
        const cell = cells.get(row.midi);
        if (!cell) return null;
        return (
          <KeyRow
            key={`roll-key-${row.midi}`}
            x={TAG_W}
            y={cell.top}
            height={cell.height}
            midi={row.midi}
            compact={compact}
          />
        );
      })}

      <LaneGrid top={headerH} height={laneHeight} width={width} times={times} />

      {[...cells.entries()].map(([midi, cell]) =>
        ((midi % 12) + 12) % 12 === 0 ? (
          <line
            key={`roll-c-${midi}`}
            x1={left}
            x2={width - RIGHT_PAD}
            y1={cell.top + cell.height}
            y2={cell.top + cell.height}
            stroke="var(--key-line)"
            strokeWidth={0.7}
            opacity={0.16}
          />
        ) : null,
      )}

      <RollNotes
        events={events.filter((event) => event.hand === "left")}
        hand="left"
        times={times}
        yForMidi={yForMidi}
        compact={compact}
      />
      <RollNotes
        events={events.filter((event) => event.hand === "right")}
        hand="right"
        times={times}
        yForMidi={yForMidi}
        compact={compact}
      />
    </svg>
  );
}

export function PianoRollChart({
  charts,
  width,
  compact = false,
}: {
  charts: ChartMeasure[];
  width: number;
  compact?: boolean;
}) {
  const systems = groupChartsForLayout(charts, "roll", width);
  return (
    <div className="space-y-4">
      {systems.map((system, index) => (
        <section
          key={`${index}-${system[0].measure.number}`}
          aria-label={`Music system ${index + 1}`}
          className="overflow-hidden rounded-2xl border border-line bg-surface"
          style={{ width: "100%", boxSizing: "border-box" }}
        >
          <RollSystem system={system} width={width} compact={compact} />
        </section>
      ))}
    </div>
  );
}
